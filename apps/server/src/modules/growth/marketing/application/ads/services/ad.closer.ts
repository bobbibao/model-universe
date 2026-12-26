import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { Ad } from '../../../domain/ads/ad.entity.js';
import { AD_REPOSITORY, type IAdRepository } from '../ports/ad.repository.interface.js';
import { BUDGET_LEDGER, type IBudgetLedger } from '../ports/budget.ledger.interface.js';

/** Ends an ad for good and gives back what it did not spend. `AdDelivery.stop` follows after the transaction. */
@Injectable()
export class AdCloser {
  constructor(
    @Inject(AD_REPOSITORY) private readonly ads: IAdRepository,
    @Inject(BUDGET_LEDGER) private readonly ledger: IBudgetLedger,
  ) {}

  /** Answers how much was given back. */
  async close(ad: Ad, status: 'ended' | 'reverted', transaction: ITransaction): Promise<number> {
    if (!ad.close(status)) return 0;
    await this.ads.save(ad, transaction);
    const { ref: adRef, totalBudgetVnd: amountVnd } = ad.props;
    return this.ledger.release({ adRef, amountVnd, agentActionId: null }, transaction);
  }
}
