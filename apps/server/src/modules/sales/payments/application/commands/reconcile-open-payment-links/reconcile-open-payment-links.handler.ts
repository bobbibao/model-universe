import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { PaymentLinkReconciler } from '../../services/payment-link.reconciler.js';
import { type IPaymentGateway, PAYMENT_GATEWAY } from '../../ports/payment-gateway.interface.js';
import { type IPaymentLinkRepository, PAYMENT_LINK_REPOSITORY } from '../../ports/payment-link.repository.interface.js';
import { ReconcileOpenPaymentLinksCommand } from './reconcile-open-payment-links.command.js';

const MINUTE_MS = 60_000;
const BATCH_SIZE = 20;

@CommandHandler(ReconcileOpenPaymentLinksCommand)
export class ReconcileOpenPaymentLinksHandler implements ICommandHandler<ReconcileOpenPaymentLinksCommand> {
  constructor(
    @Inject(PAYMENT_GATEWAY) private readonly gateway: IPaymentGateway,
    @Inject(PAYMENT_LINK_REPOSITORY) private readonly links: IPaymentLinkRepository,
    private readonly reconciler: PaymentLinkReconciler,
  ) {}

  async execute(): Promise<void> {
    if (!this.gateway.isEnabled) return;
    const now = Date.now();
    const links = await this.links.listUnchecked({
      checkedBefore: new Date(now - 2 * MINUTE_MS),
      // Still payable, or expired within the last hour: a payment may have arrived just before the deadline.
      expiresAfter: new Date(now - 60 * MINUTE_MS),
      limit: BATCH_SIZE,
    });
    for (const link of links) {
      await this.reconciler.reconcile(link);
      await this.links.markChecked(link.props.id);
    }
  }
}
