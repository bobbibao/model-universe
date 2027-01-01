import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { HoldChanger } from '../../services/hold.changer.js';

import { ExtendHoldCommand } from './extend-hold.command.js';

@CommandHandler(ExtendHoldCommand)
export class ExtendHoldHandler implements ICommandHandler<ExtendHoldCommand> {
  constructor(private readonly changer: HoldChanger) {}

  execute({ holdId, staffUserId, days, reason }: ExtendHoldCommand): Promise<void> {
    return this.changer.change({ holdId }, (hold) => {
      hold.extend(days, new Date());
      const details = { days, expiresAt: hold.props.expiresAt };
      return { actorUserId: staffUserId, action: 'extended', reason, details };
    });
  }
}
