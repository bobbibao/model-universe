import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ShippingFacade } from '../../../../shipping/index.js';
import type { IHoldRecipient } from '../../../domain/hold.entity.js';
import { HoldChanger } from '../../services/hold.changer.js';
import { type DeliveryRequest, RequestDeliveryCommand } from './request-delivery.command.js';

@CommandHandler(RequestDeliveryCommand)
export class RequestDeliveryHandler implements ICommandHandler<RequestDeliveryCommand> {
  constructor(
    private readonly changer: HoldChanger,
    private readonly shipping: ShippingFacade,
  ) {}

  async execute({ holdId, customerUserId, request }: RequestDeliveryCommand): Promise<void> {
    const { deliveryMethod } = request;
    const recipient = await this.recipientOf(request);
    await this.changer.change({ holdId, ownerUserId: customerUserId }, (hold) => {
      hold.requestDelivery(deliveryMethod, recipient, new Date());
      return {
        actorUserId: customerUserId,
        action: 'delivery_requested',
        reason: 'Customer requested fulfillment; COD is limited to the unpaid balance.',
        details: { deliveryMethod, remainingVnd: hold.remainingVnd },
      };
    });
  }

  /** Who collects at the shop gets the address of the shop, like in a checkout. */
  private async recipientOf(request: DeliveryRequest): Promise<IHoldRecipient> {
    if (request.deliveryMethod === 'delivery') return { ...request.recipient, meeting: null };
    const { recipient, meeting } = request;
    const { address, city } = await this.shipping.planMeeting(meeting);
    return { ...recipient, address, ward: null, district: null, city, meeting };
  }
}
