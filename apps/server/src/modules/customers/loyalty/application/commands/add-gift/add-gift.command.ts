import { Command } from '@nestjs/cqrs';
import type { IGift } from '../../ports/reward.repository.interface.js';

/** Offers one of the shop's own products for points. */
export class AddGiftCommand extends Command<IGift> {
  constructor(
    readonly staffUserId: number,
    readonly gift: Pick<IGift, 'productId' | 'pointsCost' | 'titleEn' | 'titleVi'>,
  ) {
    super();
  }
}
