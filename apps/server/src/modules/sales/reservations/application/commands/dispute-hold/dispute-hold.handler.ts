import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { HoldChanger } from '../../services/hold.changer.js';

import { DisputeHoldCommand } from './dispute-hold.command.js';

@CommandHandler(DisputeHoldCommand)
export class DisputeHoldHandler implements ICommandHandler<DisputeHoldCommand> {
  constructor(private readonly changer: HoldChanger) {}

  execute({ ref, actorUserId, reason }: DisputeHoldCommand): Promise<void> {
    return this.changer.change(ref, (hold) => {
      hold.dispute();
      return { actorUserId, action: ref.ownerUserId === undefined ? 'dispute' : 'customer_dispute', reason };
    });
  }
}
