import { Command } from '@nestjs/cqrs';
import type { DeliveryMethod, IHoldRecipient } from '../../../domain/hold.entity.js';

/** The customer wants the goods now: delivered, or handed over at the shop. */
export class RequestDeliveryCommand extends Command<void> {
  constructor(
    readonly holdId: number,
    readonly customerUserId: number,
    readonly deliveryMethod: DeliveryMethod,
    readonly recipient: IHoldRecipient,
  ) {
    super();
  }
}
