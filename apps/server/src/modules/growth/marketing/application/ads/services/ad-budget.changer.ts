import { Inject, Injectable } from '@nestjs/common';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import type { Ad } from '../../../domain/ads/ad.entity.js';
import { AD_REPOSITORY, type IAdRepository } from '../ports/ad.repository.interface.js';
import { BUDGET_LEDGER, type IBudgetLedger } from '../ports/budget.ledger.interface.js';
import { AdDelivery } from './ad.delivery.js';

interface IBudget {
  readonly dailyBudgetVnd: number;
  readonly totalBudgetVnd: number;
}

/**
 * Raises and lowers what an ad may spend a day. More money is reserved before the platform may spend it, and given back
 * only after the platform spends less.
 */
@Injectable()
export class AdBudgetChanger {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(AD_REPOSITORY) private readonly ads: IAdRepository,
    @Inject(BUDGET_LEDGER) private readonly ledger: IBudgetLedger,
    private readonly delivery: AdDelivery,
  ) {}

  /** In the transaction that allowed it. `finishRaise` follows. */
  async reserveRaise(
    ad: Ad,
    dailyBudgetVnd: number,
    amountVnd: number,
    now: Date,
    agentActionId: number | null,
    transaction: ITransaction,
  ): Promise<void> {
    await this.ledger.reserve({ adRef: ad.props.ref, amountVnd, agentActionId }, now, transaction);
    const spentVnd = await this.ledger.spentByAd(ad.props.ref, transaction);
    ad.setBudget(dailyBudgetVnd, ad.props.totalBudgetVnd + amountVnd, spentVnd);
    await this.ads.save(ad, transaction);
  }

  /** `before`: what the ad goes back to when the platform refuses. */
  async finishRaise(ad: Ad, before: IBudget, reservedVnd: number): Promise<void> {
    try {
      await this.delivery.setDailyBudget(ad, ad.props.dailyBudgetVnd);
    } catch (error) {
      await this.giveBack(ad.props.ref, before, reservedVnd, null);
      throw error;
    }
  }

  async lower(ref: string, dailyBudgetVnd: number, now: Date, agentActionId: number | null): Promise<void> {
    const ad = await this.require(ref);
    await this.delivery.setDailyBudget(ad, dailyBudgetVnd);
    const savedVnd = -ad.budgetDifferenceVnd(dailyBudgetVnd, now);
    const budget = { dailyBudgetVnd, totalBudgetVnd: ad.props.totalBudgetVnd - savedVnd };
    await this.giveBack(ref, budget, savedVnd, agentActionId);
  }

  /** Takes a raise back. */
  async revertRaise(ref: string, before: IBudget, reservedVnd: number): Promise<void> {
    await this.delivery.setDailyBudget(await this.require(ref), before.dailyBudgetVnd);
    await this.giveBack(ref, before, reservedVnd, null);
  }

  private async require(ref: string): Promise<Ad> {
    const ad = await this.ads.find(ref);
    if (!ad) throw new NotFoundError('The ad was not found.');
    return ad;
  }

  private giveBack(ref: string, budget: IBudget, amountVnd: number, agentActionId: number | null): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const ad = await this.ads.lock(ref, transaction);
      // Equal: somebody gave it back already.
      if (!ad || ad.props.dailyBudgetVnd === budget.dailyBudgetVnd) return;
      await this.ledger.release({ adRef: ref, amountVnd, agentActionId }, transaction);
      const spentVnd = await this.ledger.spentByAd(ref, transaction);
      ad.setBudget(budget.dailyBudgetVnd, budget.totalBudgetVnd, spentVnd);
      await this.ads.save(ad, transaction);
    });
  }
}
