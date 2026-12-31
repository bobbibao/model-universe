import { Command } from '@nestjs/cqrs';
import type { IGift, IGiftTerms } from '../../../domain/gift.policy.js';

export class AddOrderGiftCommand extends Command<IGift> {
  constructor(
    readonly staffUserId: number,
    readonly terms: IGiftTerms,
    readonly stock: number,
  ) {
    super();
  }
}
