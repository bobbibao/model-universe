import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  type ITransaction,
  type IUnitOfWork,
  UNIT_OF_WORK,
} from '../../../../../common/application/unit-of-work.interface.js';
import { ConflictError } from '../../../../../common/domain/errors/conflict.error.js';
import { UnavailableError } from '../../../../../common/domain/errors/unavailable.error.js';
import type { IBuyer, IPayableSnapshot } from '../../domain/payable-snapshot.interface.js';
import { maxPaymentAttempts, paymentLabel, paymentMemo, returnPath } from '../../domain/payable.js';
import { type IPaymentLinkDetails, PaymentLink } from '../../domain/payment-link.js';
import { generateProviderOrderCode } from '../../domain/provider-order-code.js';
import { isUpfrontPaid } from '../../domain/receipt.policy.js';
import { PayableRegistry } from '../payable.registry.js';
import { PaymentLinkUpdater } from '../payment-link.updater.js';
import { type IPaymentLinkView, toPaymentLinkView } from '../payment-link.view.js';
import { type IPaymentGateway, PAYMENT_GATEWAY } from '../ports/payment-gateway.interface.js';
import { type IPaymentLinkRepository, PAYMENT_LINK_REPOSITORY } from '../ports/payment-link.repository.interface.js';
import { type IPaymentOptions, PAYMENT_OPTIONS } from '../ports/payment-options.interface.js';
import { CreatePaymentLinkCommand } from './create-payment-link.command.js';

const MINUTE_MS = 60_000;
/** A QR about to expire is not worth showing again. */
const MIN_REUSE_MS = 2 * MINUTE_MS;
const MAX_ORDER_CODES = 3;

@CommandHandler(CreatePaymentLinkCommand)
export class CreatePaymentLinkHandler implements ICommandHandler<CreatePaymentLinkCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(PAYMENT_LINK_REPOSITORY) private readonly links: IPaymentLinkRepository,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: IPaymentGateway,
    @Inject(PAYMENT_OPTIONS) private readonly options: IPaymentOptions,
    private readonly payables: PayableRegistry,
    private readonly updater: PaymentLinkUpdater,
  ) {}

  async execute(command: CreatePaymentLinkCommand): Promise<IPaymentLinkView> {
    if (!this.gateway.isEnabled)
      throw new UnavailableError('Online payment is not configured.', { reason: 'PAYMENT_UNAVAILABLE' });
    const { link, buyer } = await this.unitOfWork.run((transaction) => this.reserve(command, transaction));
    return toPaymentLinkView(link) ?? (await this.openAtProvider(link, buyer, command));
  }

  /** The open link to show again, or a new one that the provider does not know yet. */
  private async reserve({ payable, ownerUserId }: CreatePaymentLinkCommand, transaction: ITransaction) {
    const snapshot = await this.payables.get(payable, { ownerUserId, transaction });
    this.assertPayable(snapshot);
    const { buyer, upfrontDueVnd: amountVnd, paymentDueAt } = snapshot;
    const now = Date.now();
    const open = await this.links.findPayable(payable, amountVnd, new Date(now + MIN_REUSE_MS), transaction);
    if (open) return { link: open, buyer };

    if ((await this.links.countAttempts(payable, transaction)) >= maxPaymentAttempts(payable))
      throw new ConflictError('Too many payment attempts. Contact the shop.');
    const id = await this.links.nextId(transaction);
    const link = PaymentLink.create({
      id,
      payable,
      providerOrderCode: generateProviderOrderCode(id),
      amountVnd,
      description: paymentMemo(payable),
      expiresAt: new Date(Math.min(now + this.options.linkMinutes * MINUTE_MS, paymentDueAt.getTime())),
    });
    await this.links.add(link, transaction);
    return { link, buyer };
  }

  private assertPayable(payable: IPayableSnapshot): void {
    if (!payable.isOpen) throw new ConflictError('There is no payment to make online.');
    if (isUpfrontPaid(payable))
      throw new ConflictError('The upfront payment is already received.', { reason: 'ALREADY_PAID' });
    if (payable.paymentDueAt.getTime() <= Date.now())
      throw new ConflictError('The payment deadline has passed. Order again from the bag.', {
        reason: 'PAYMENT_EXPIRED',
      });
  }

  private async openAtProvider(
    link: PaymentLink,
    buyer: IBuyer,
    command: CreatePaymentLinkCommand,
  ): Promise<IPaymentLinkView> {
    const { id } = link.props;
    let details: IPaymentLinkDetails;
    try {
      details = await this.createAtProvider(link, buyer, command);
    } catch (error) {
      await this.updater.update(id, (current) => {
        current.close('FAILED');
      });
      throw error;
    }
    const opened = await this.updater.update(id, (current) => {
      current.attachDetails(details);
    });
    const view = toPaymentLinkView(opened);
    if (view) return view;
    // The order was cancelled while the provider created the QR: nothing may be paid into it.
    await this.gateway.cancelLink(opened.props.providerOrderCode, 'The order was cancelled.');
    throw new ConflictError('There is no payment to make online.');
  }

  private async createAtProvider(
    { props }: PaymentLink,
    buyer: IBuyer,
    { payable, locale }: CreatePaymentLinkCommand,
  ): Promise<IPaymentLinkDetails> {
    let { providerOrderCode } = props;
    for (let attempt = 1; ; attempt++) {
      const result = await this.gateway.createLink({
        providerOrderCode,
        amountVnd: props.amountVnd,
        description: props.description,
        itemName: paymentLabel(payable),
        expiresAt: props.expiresAt,
        returnUrl: this.options.shopPublicUrl + returnPath(payable, locale, 'return'),
        cancelUrl: this.options.shopPublicUrl + returnPath(payable, locale, 'cancel'),
        buyer,
      });
      if (result.outcome === 'created') return result.details;
      if (attempt === MAX_ORDER_CODES)
        throw new UnavailableError('The payment page could not be opened. Please try again.', {
          reason: 'PAYMENT_UNAVAILABLE',
          isRetryable: true,
        });
      const nextCode = generateProviderOrderCode(props.id, attempt);
      providerOrderCode = nextCode;
      await this.updater.update(props.id, (current) => {
        current.changeProviderOrderCode(nextCode);
      });
    }
  }
}
