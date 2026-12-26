import { Command } from '@nestjs/cqrs';
import type { IRedemption } from '../../../../domain/rewards/redemption.entity.js';

/** Staff handed the gift over or sent it. Safe to repeat with the same reference. */
export class FulfillGiftCommand extends Command<IRedemption> {
  constructor(
    readonly redemptionId: number,
    readonly staffUserId: number,
    readonly fulfillmentReference: string,
  ) {
    super();
  }
}
