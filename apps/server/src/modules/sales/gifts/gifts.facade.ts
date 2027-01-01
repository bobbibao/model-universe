import type { IGivenGift } from '#common/domain/given-gift.js';
import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import {
  GIFT_REPOSITORY,
  type GiftQuantity,
  type IGiftRepository,
} from './application/ports/gift.repository.interface.js';
import { giftsFor, type IGiftedLine } from './domain/gift.policy.js';

/** What other modules may ask of gifts. */
@Injectable()
export class GiftsFacade {
  constructor(@Inject(GIFT_REPOSITORY) private readonly gifts: IGiftRepository) {}

  /** What comes with these goods of the shop now. */
  async findFor(lines: readonly IGiftedLine[]): Promise<IGivenGift[]> {
    return giftsFor(await this.gifts.listActive(), lines);
  }

  /** The same for an order: they stay available until the transaction ends. Lock the products first. */
  async lockFor(lines: readonly IGiftedLine[], transaction: ITransaction): Promise<IGivenGift[]> {
    return giftsFor(await this.gifts.lockActive(transaction), lines);
  }

  /** Out of the stock; only what `lockFor` answered in this transaction. */
  take(gifts: readonly GiftQuantity[], transaction: ITransaction): Promise<void> {
    return this.gifts.take(gifts, transaction);
  }

  giveBack(gifts: readonly GiftQuantity[], transaction: ITransaction): Promise<void> {
    return this.gifts.giveBack(gifts, transaction);
  }
}
