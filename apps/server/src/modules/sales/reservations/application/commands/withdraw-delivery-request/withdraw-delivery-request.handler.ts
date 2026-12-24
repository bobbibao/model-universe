import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { HoldChanger } from '../../services/hold.changer.js';

import { WithdrawDeliveryRequestCommand } from './withdraw-delivery-request.command.js';

@CommandHandler(WithdrawDeliveryRequestCommand)
export class WithdrawDeliveryRequestHandler implements ICommandHandler<WithdrawDeliveryRequestCommand> {
  constructor(private readonly changer: HoldChanger) {}

  execute({ holdId, customerUserId }: WithdrawDeliveryRequestCommand): Promise<void> {
    return this.changer.change({ holdId, ownerUserId: customerUserId }, (hold) => {
      hold.withdrawDeliveryRequest(new Date());
      const reason = 'Customer cancelled the unconfirmed fulfillment request.';
      return { actorUserId: customerUserId, action: 'delivery_request_cancelled', reason };
    });
  }
}
