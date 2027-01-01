import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { StockFacade } from '../../../../../catalog/inventory/index.js';
import { IdentityFacade } from '../../../../../customers/identity/index.js';
import { LoyaltyFacade } from '../../../../../customers/loyalty/index.js';
import { OrdersFacade } from '../../../../orders/index.js';
import { PaymentsFacade } from '../../../../payments/index.js';
import { ShippingFacade } from '../../../../shipping/index.js';
import type { Hold, IHoldRecipient } from '../../../domain/hold.entity.js';
import { HoldChanger } from '../../services/hold.changer.js';

import { ConfirmDeliveryCommand } from './confirm-delivery.command.js';

const orderNote = ({ props, remainingVnd }: Hold, note: string | null): string => {
  const way = props.deliveryMethod === 'pickup' ? 'nhận trực tiếp' : 'giao hàng';
  const facts = `Từ giữ hàng #${props.id} · ${way} · thu khi nhận ${remainingVnd.toLocaleString('vi-VN')} ₫.`;
  return note ? `${note}\n${facts}` : facts;
};

@CommandHandler(ConfirmDeliveryCommand)
export class ConfirmDeliveryHandler implements ICommandHandler<ConfirmDeliveryCommand> {
  constructor(
    private readonly changer: HoldChanger,
    private readonly orders: OrdersFacade,
    private readonly payments: PaymentsFacade,
    private readonly stock: StockFacade,
    private readonly loyalty: LoyaltyFacade,
    private readonly identity: IdentityFacade,
    private readonly shipping: ShippingFacade,
  ) {}

  async execute({ holdId, staffUserId }: ConfirmDeliveryCommand): Promise<void> {
    await this.changer.change({ holdId }, async (hold, transaction) => {
      if (hold.props.orderId !== null) return null;
      const now = new Date();
      const recipient = hold.requireDeliverable(now);
      const orderId = await this.placeOrder(hold, recipient, transaction);
      await this.moveDeposit(hold, orderId, staffUserId, transaction);
      await this.orders.confirm(orderId, staffUserId, transaction);

      const { id, productId, quantity, isCouponReserved, couponBudgetVnd } = hold.props;
      // The goods left the stock when the hold started.
      await this.stock.passOn({ type: 'reservation', id }, { type: 'order', id: orderId }, transaction);
      await this.stock.recordSold([{ productId, quantity }], transaction);
      if (isCouponReserved) {
        const { couponCode } = hold;
        const used = { couponCode, voucherDiscountVnd: couponBudgetVnd, freeshipCode: null, shippingDiscountVnd: 0 };
        await this.loyalty.moveToOrder(used, id, orderId, transaction);
      }
      hold.becomeOrder(orderId, now);
      return {
        actorUserId: staffUserId,
        action: 'fulfillment_confirmed',
        reason: 'Shop confirmed fulfillment and stopped expiry; stock allocation transferred to order.',
        details: { orderId, codDueVnd: hold.remainingVnd },
      };
    });
    // From now on the rest is collected on delivery.
    await this.payments.cancelLinks({ type: 'reservation', id: holdId }, 'The hold became an order.');
  }

  private async placeOrder(hold: Hold, recipient: IHoldRecipient, transaction: ITransaction): Promise<number> {
    const { props, isPaidInFull, couponCode } = hold;
    const { customerUserId, productId, productName, imageUrl, quantity, unitPriceVnd, snapshot } = props;
    const { note, meeting, ...contact } = recipient;
    const visit = meeting && this.shipping.requestMeeting(meeting, contact, customerUserId);
    const orderId = await this.orders.place(
      {
        customerUserId,
        subtotalVnd: props.originalMerchandiseVnd,
        discountVnd: props.discountVnd,
        shippingFeeVnd: 0,
        shippingDiscountVnd: 0,
        totalVnd: props.totalVnd,
        // The deposit is the upfront payment; what is left is collected on delivery.
        upfrontDueVnd: props.paidVnd,
        paymentPlan: isPaidInFull ? 'full' : 'deposit',
        paymentDueAt: null,
        couponCode,
        freeshipCode: null,
        benefitSnapshot: props.benefitSnapshot,
        // Without a visit staff arrange the delivery with the customer.
        fulfillmentMethod: visit ? 'DIRECT_MEETING' : null,
        shippingQuote: null,
        meeting: visit && { ...visit.meeting },
        handoverCode: visit?.handoverCode ?? null,
        recipient: contact,
        area: null,
        note: orderNote(hold, note),
        checkoutKey: null,
        checkoutDigest: null,
        attribution: null,
        hasMarketingConsent: false,
        gifts: [],
        lines: [{ productId, productName, imageUrl, quantity, unitPriceVnd, snapshot }],
      },
      transaction,
    );
    const learned = { ...contact, isDeliveryAddress: props.deliveryMethod !== 'pickup' };
    await this.identity.learnFromOrder(customerUserId, learned, transaction);
    return orderId;
  }

  /** Recorded once, so that nobody confirms a bank transfer again and a cancelled order is refunded like any other. */
  private async moveDeposit(
    { props }: Hold,
    orderId: number,
    actorUserId: number,
    transaction: ITransaction,
  ): Promise<void> {
    const { id, paidVnd: amountVnd } = props;
    await this.orders.receiveUpfront(orderId, amountVnd, transaction);
    const reason = `Cọc đã xác nhận ở giữ hàng #${id}.`;
    const deposit = { orderId, amountVnd, externalReference: `HOLD-${id}`, actorUserId, reason };
    await this.payments.recordTransferredDeposit(deposit, transaction);
  }
}
