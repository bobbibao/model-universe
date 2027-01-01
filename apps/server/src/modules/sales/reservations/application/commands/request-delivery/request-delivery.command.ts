import { Command } from '@nestjs/cqrs';
import type { IMeetingWish } from '@mu/domain';
import type { IHoldRecipient } from '../../../domain/hold.entity.js';

/** Brought to an address, or collected at the shop at a time the customer chose. */
export type DeliveryRequest =
  | { readonly deliveryMethod: 'delivery'; readonly recipient: Omit<IHoldRecipient, 'meeting'> }
  | {
      readonly deliveryMethod: 'pickup';
      readonly recipient: Pick<IHoldRecipient, 'recipientName' | 'phone' | 'note'>;
      readonly meeting: IMeetingWish;
    };

/** The customer wants the goods now: delivered, or handed over at the shop. */
export class RequestDeliveryCommand extends Command<void> {
  constructor(
    readonly holdId: number,
    readonly customerUserId: number,
    readonly request: DeliveryRequest,
  ) {
    super();
  }
}
