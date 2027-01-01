import { Command } from '@nestjs/cqrs';
import type { GiftRecipient, IRedemption } from '../../../../domain/rewards/redemption.entity.js';

/** The member says where a gift should go. */
export class RequestGiftDeliveryCommand extends Command<IRedemption> {
  constructor(
    readonly redemptionId: number,
    readonly userId: number,
    readonly recipient: GiftRecipient,
  ) {
    super();
  }
}
