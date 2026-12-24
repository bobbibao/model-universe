import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { PaymentsFacade } from '../../../../payments/index.js';
import { HoldChanger } from '../../services/hold.changer.js';

import { CancelHoldCommand } from './cancel-hold.command.js';

@CommandHandler(CancelHoldCommand)
export class CancelHoldHandler implements ICommandHandler<CancelHoldCommand> {
  constructor(
    private readonly changer: HoldChanger,
    private readonly payments: PaymentsFacade,
  ) {}

  async execute({ ref, actorUserId, reason }: CancelHoldCommand): Promise<void> {
    const isByCustomer = ref.ownerUserId !== undefined;
    await this.changer.change(ref, async (hold, transaction) => {
      const { status, paidVnd: depositVnd } = hold.props;
      if (status === 'cancelled') return null;
      if (isByCustomer && depositVnd > 0) {
        hold.requestCancellation();
        return { actorUserId, action: 'cancel_requested', reason, details: { depositVnd, reviewRequired: true } };
      }
      await this.changer.release(hold, 'cancelled', transaction);
      const details = { depositVnd, depositDisposition: 'pending_staff_reconciliation' };
      return { actorUserId, action: 'cancelled', reason, details };
    });
    // Money that still arrives is kept apart and given back.
    await this.payments.cancelLinks({ type: 'reservation', id: ref.holdId }, reason);
  }
}
