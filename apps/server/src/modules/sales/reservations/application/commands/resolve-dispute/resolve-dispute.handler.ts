import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { HoldChanger } from '../../services/hold.changer.js';

import { ResolveDisputeCommand } from './resolve-dispute.command.js';

@CommandHandler(ResolveDisputeCommand)
export class ResolveDisputeHandler implements ICommandHandler<ResolveDisputeCommand> {
  constructor(private readonly changer: HoldChanger) {}

  execute({ holdId, staffUserId, legalReference, reason }: ResolveDisputeCommand): Promise<void> {
    return this.changer.change({ holdId }, (hold) => {
      hold.resolveDispute();
      return { actorUserId: staffUserId, action: 'resolve_dispute', reason, details: { legalReference } };
    });
  }
}
