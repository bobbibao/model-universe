import { Command } from '@nestjs/cqrs';
import type { IMeetingWish } from '@mu/domain';

/** The customer wants to come at another time. */
export class RequestMeetingChangeCommand extends Command<void> {
  constructor(
    readonly orderId: number,
    readonly customerUserId: number,
    readonly wish: IMeetingWish,
  ) {
    super();
  }
}
