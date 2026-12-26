import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { isUpfrontPaid } from '../../../domain/receipt.policy.js';
import { type IPaymentOptions, PAYMENT_OPTIONS } from '../../commands/create-payment-link/payment-options.interface.js';
import { PayableRegistry } from '../../services/payable.registry.js';
import { toPaymentLinkView } from '../payment-link.view.js';
import { type IPaymentGateway, PAYMENT_GATEWAY } from '../../ports/payment-gateway.interface.js';
import { type IPaymentLinkRepository, PAYMENT_LINK_REPOSITORY } from '../../ports/payment-link.repository.interface.js';
import { GetPaymentStatusQuery, type IPaymentStatusView } from './get-payment-status.query.js';

@QueryHandler(GetPaymentStatusQuery)
export class GetPaymentStatusHandler implements IQueryHandler<GetPaymentStatusQuery> {
  constructor(
    @Inject(PAYMENT_GATEWAY) private readonly gateway: IPaymentGateway,
    @Inject(PAYMENT_LINK_REPOSITORY) private readonly links: IPaymentLinkRepository,
    @Inject(PAYMENT_OPTIONS) private readonly options: IPaymentOptions,
    private readonly payables: PayableRegistry,
  ) {}

  async execute({ payable, ownerUserId }: GetPaymentStatusQuery): Promise<IPaymentStatusView> {
    const snapshot = await this.payables.get(payable, { ownerUserId });
    const { prepaidVnd, upfrontDueVnd, paymentDueAt } = snapshot;
    const isPaid = isUpfrontPaid(snapshot);
    const link = isPaid ? null : await this.links.findPayable(payable, upfrontDueVnd, new Date());
    return {
      onlinePayment: this.gateway.isEnabled,
      paid: isPaid,
      prepaidVnd,
      upfrontDueVnd,
      paymentDueAt,
      link: link && toPaymentLinkView(link),
      receivingAccount: this.gateway.isEnabled ? null : this.options.receivingAccount,
    };
  }
}
