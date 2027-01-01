import { Command } from '@nestjs/cqrs';

/** Orders that have the gift keep it. */
export class RemoveOrderGiftCommand extends Command<void> {
  constructor(
    readonly giftId: number,
    readonly staffUserId: number,
  ) {
    super();
  }
}
