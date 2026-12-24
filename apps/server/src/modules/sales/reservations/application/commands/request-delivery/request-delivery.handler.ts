import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { HoldChanger } from '../../services/hold.changer.js';

import { RequestDeliveryCommand } from './request-delivery.command.js';

@CommandHandler(RequestDeliveryCommand)
export class RequestDeliveryHandler implements ICommandHandler<RequestDeliveryCommand> {
  constructor(private readonly changer: HoldChanger) {}

  execute({ holdId, customerUserId, deliveryMethod, recipient }: RequestDeliveryCommand): Promise<void> {
    return this.changer.change({ holdId, ownerUserId: customerUserId }, (hold) => {
      hold.requestDelivery(deliveryMethod, recipient, new Date());
      return {
        actorUserId: customerUserId,
        action: 'delivery_requested',
        reason: 'Customer requested fulfillment; COD is limited to the unpaid balance.',
        details: { deliveryMethod, remainingVnd: hold.remainingVnd },
      };
    });
  }
}
