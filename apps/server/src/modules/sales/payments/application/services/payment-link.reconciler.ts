import { Inject, Injectable, Logger } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '../../../../../common/application/unit-of-work.interface.js';
import { CLOSED_LINK_STATUSES, type PaymentLink } from '../../domain/payment-link.js';
import { RecordProviderPaymentCommand } from '../commands/record-provider-payment/record-provider-payment.command.js';
import { PaymentLinkUpdater } from './payment-link.updater.js';
import { type IPaymentGateway, PAYMENT_GATEWAY } from '../ports/payment-gateway.interface.js';
import { type IPaymentLedger, PAYMENT_LEDGER } from '../ports/payment-ledger.interface.js';

/** Asks payOS what became of a link, for when its webhook was lost or late. */
@Injectable()
export class PaymentLinkReconciler {
  private readonly logger = new Logger(PaymentLinkReconciler.name);

  constructor(
    @Inject(PAYMENT_GATEWAY) private readonly gateway: IPaymentGateway,
    @Inject(PAYMENT_LEDGER) private readonly ledger: IPaymentLedger,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly updater: PaymentLinkUpdater,
    private readonly commandBus: CommandBus,
  ) {}

  /** Never rejects: one link payOS cannot answer for must not keep the others waiting. The next run asks again. */
  async reconcile(link: PaymentLink): Promise<void> {
    try {
      await this.apply(link);
    } catch (error) {
      this.logger.warn({ err: error, providerOrderCode: link.props.providerOrderCode }, 'Payment link not reconciled');
    }
  }

  private async apply({ props: { id, providerOrderCode } }: PaymentLink): Promise<void> {
    const { status, ...payment } = await this.gateway.getLink(providerOrderCode);
    if (status === 'PAID') {
      await this.commandBus.execute(new RecordProviderPaymentCommand(payment));
      return;
    }
    await this.unitOfWork.run((transaction) => this.ledger.addSources(id, payment, transaction));
    const closed = CLOSED_LINK_STATUSES.find((candidate) => candidate === status);
    if (closed)
      await this.updater.update(id, (link) => {
        link.close(closed);
      });
  }
}
