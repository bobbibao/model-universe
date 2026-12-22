import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { OPEN_LINK_STATUSES } from '../../../domain/payment-link.js';
import { PayableRegistry } from '../../services/payable.registry.js';
import { PaymentLinkReconciler } from '../../services/payment-link.reconciler.js';
import { type IPaymentLinkRepository, PAYMENT_LINK_REPOSITORY } from '../../ports/payment-link.repository.interface.js';
import { ReconcilePaymentLinksCommand } from './reconcile-payment-links.command.js';

@CommandHandler(ReconcilePaymentLinksCommand)
export class ReconcilePaymentLinksHandler implements ICommandHandler<ReconcilePaymentLinksCommand> {
  constructor(
    @Inject(PAYMENT_LINK_REPOSITORY) private readonly links: IPaymentLinkRepository,
    private readonly payables: PayableRegistry,
    private readonly reconciler: PaymentLinkReconciler,
  ) {}

  async execute({ payable, ownerUserId }: ReconcilePaymentLinksCommand): Promise<void> {
    await this.payables.get(payable, { ownerUserId });
    for (const link of await this.links.listByStatus(payable, [...OPEN_LINK_STATUSES, 'UNDERPAID']))
      await this.reconciler.reconcile(link);
  }
}
