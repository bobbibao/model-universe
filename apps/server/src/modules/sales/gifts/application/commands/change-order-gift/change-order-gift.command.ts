import { Command } from '@nestjs/cqrs';
import type { IGift, IGiftTerms } from '../../../domain/gift.policy.js';

/** Orders that have the gift keep it as it was. */
export class ChangeOrderGiftCommand extends Command<IGift> {
  constructor(
    readonly giftId: number,
    readonly staffUserId: number,
    readonly terms: IGiftTerms,
  ) {
    super();
  }
}
