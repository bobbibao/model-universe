import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { BANK_REFERENCE_PATTERN } from '#common/domain/bank-reference.js';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { supportCompletedEvent } from '#events/returns.events.js';
import { StockFacade } from '../../../../../catalog/inventory/index.js';
import type { IOrder } from '../../../../orders/index.js';
import { PaymentsFacade } from '../../../../payments/index.js';
import { type IReturnProps, type ISupportTerms, needsHandover } from '../../../domain/return.entity.js';
import { type IReturnRepository, RETURN_REPOSITORY } from '../../ports/return.repository.interface.js';
import { ReturnChanger } from '../../services/return.changer.js';
import { SaleRefunder } from '../../services/sale.refunder.js';
import { FulfillOfferCommand, type IFulfillment } from './fulfill-offer.command.js';

/** Lock order: reference of the transfer, order, return, product. */
@CommandHandler(FulfillOfferCommand)
export class FulfillOfferHandler implements ICommandHandler<FulfillOfferCommand> {
  constructor(
    private readonly changer: ReturnChanger,
    private readonly refunder: SaleRefunder,
    private readonly payments: PaymentsFacade,
    private readonly stock: StockFacade,
    @Inject(RETURN_REPOSITORY) private readonly returns: IReturnRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  execute({ returnId, adminUserId, fulfillment }: FulfillOfferCommand): Promise<void> {
    const { expectedVersion, externalReference, details } = fulfillment;
    const before = (transaction: ITransaction) => this.payments.lockReference(externalReference, transaction);
    const fulfill: Parameters<ReturnChanger['change']>[1] = async (request, order, transaction) => {
      request.assertVersion(expectedVersion);
      if (request.props.resolutionStatus === 'resolved') {
        await this.assertSameReference(returnId, externalReference, transaction);
        return;
      }
      const terms = request.resolve();
      assertVerified(terms, fulfillment);
      const refundId = await this.refund(terms, request.props, order, { adminUserId, ...fulfillment }, transaction);
      if (terms.replacement) await this.stock.recordSold([terms.replacement], transaction);
      const { orderId, customerUserId, resolutionVersion: version } = request.props;
      const { outcome, refundVnd } = terms;
      await this.returns.addEvent(
        {
          returnId,
          actorUserId: adminUserId,
          action: 'resolved',
          version,
          terms,
          fulfillment: { externalReference, details, refundId },
        },
        transaction,
      );
      const event = { returnId, orderId, customerUserId, version, outcome, refundVnd };
      await this.events.publish([supportCompletedEvent.of(event)], { transaction });
    };
    return this.changer.change(returnId, fulfill, { before });
  }

  /** The id of the refund; `null` when no money goes back. */
  private async refund(
    { refundVnd }: ISupportTerms,
    { lines }: IReturnProps,
    order: IOrder,
    { adminUserId, externalReference, details }: IFulfillment & { readonly adminUserId: number },
    transaction: ITransaction,
  ): Promise<number | null> {
    if (refundVnd === 0) return null;
    const { id } = await this.refunder.record(
      {
        orderId: order.id,
        actorUserId: adminUserId,
        externalReference,
        merchandiseVnd: refundVnd,
        shippingVnd: 0,
        lineRefunds: await this.refunder.allocate(refundVnd, lines, order, transaction),
        reason: details,
      },
      order,
      transaction,
    );
    if (await this.returns.hasSettledReturn(id, transaction))
      throw new ConflictError('This transfer settled another return.', { reason: 'PAYMENT_REFERENCE_REUSED' });
    return id;
  }

  private async assertSameReference(
    returnId: number,
    externalReference: string,
    transaction: ITransaction,
  ): Promise<void> {
    const steps = await this.returns.listEvents([returnId], transaction);
    const done = steps.findLast(({ action }) => action === 'resolved');
    if (done?.fulfillment?.externalReference !== externalReference)
      throw new ConflictError('The return was settled with another reference.', { reason: 'ALREADY_RESOLVED' });
  }
}

const assertVerified = (terms: ISupportTerms, fulfillment: IFulfillment): void => {
  if (needsHandover(terms) && !fulfillment.isHandoverVerified)
    throw new InvalidRequestError('Check first that the customer got the goods or the repair.', {
      reason: 'HANDOVER_NOT_VERIFIED',
    });
  if (terms.refundVnd === 0) return;
  if (!fulfillment.isMoneyVerified)
    throw new InvalidRequestError('Check first that the money left the bank account.', {
      reason: 'MONEY_NOT_VERIFIED',
    });
  if (!BANK_REFERENCE_PATTERN.test(fulfillment.externalReference))
    throw new InvalidRequestError('Use the reference of the transfer at the bank.', { reason: 'REFERENCE_INVALID' });
};
