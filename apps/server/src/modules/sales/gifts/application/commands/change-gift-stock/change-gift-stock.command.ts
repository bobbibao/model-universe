import { Command } from '@nestjs/cqrs';
import type { IGift } from '../../../domain/gift.policy.js';

export class ChangeGiftStockCommand extends Command<IGift> {
  constructor(
    readonly giftId: number,
    readonly staffUserId: number,
    /** Pieces that came in, or with a minus were lost. */
    readonly change: number,
  ) {
    super();
  }
}
