import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { Ad } from '../../../domain/ads/ad.entity.js';
import { AD_REPOSITORY, type IAdRepository } from '../ports/ad.repository.interface.js';
import { BUDGET_LEDGER, type IBudgetLedger } from '../ports/budget.ledger.interface.js';

/** Saves a new ad and reserves its whole budget in this month. `AdDelivery.create` follows after the transaction. */
@Injectable()
export class AdOpener {
  constructor(
    @Inject(AD_REPOSITORY) private readonly ads: IAdRepository,
    @Inject(BUDGET_LEDGER) private readonly ledger: IBudgetLedger,
  ) {}

  async open(ad: Ad, now: Date, transaction: ITransaction): Promise<Ad> {
    const { ref: adRef, totalBudgetVnd: amountVnd, agentActionId } = ad.props;
    await this.ledger.reserve({ adRef, amountVnd, agentActionId }, now, transaction);
    await this.ads.add(ad, transaction);
    return ad;
  }
}
