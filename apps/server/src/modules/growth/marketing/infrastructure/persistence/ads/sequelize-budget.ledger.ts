import { Inject, Injectable } from '@nestjs/common';
import { QueryTypes, type Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { businessDay } from '#common/domain/business-day.js';
import { ConflictError } from '#common/domain/errors.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IBudgetEntry, IBudgetLedger } from '../../../application/ads/ports/budget.ledger.interface.js';
import {
  GROWTH_SETTINGS_READER,
  type IGrowthSettingsReader,
} from '../../../application/agent/ports/growth-settings.reader.interface.js';
import { type IMonthlyBudget, remainingVnd } from '../../../domain/ads/budget.policy.js';
import { type BudgetEntryKind, MarketingBudgetEntryModel } from './marketing-budget-entry.model.js';
import { MarketingBudgetPeriodModel } from './marketing-budget-period.model.js';

interface IPeriodRow extends IMonthlyBudget {
  readonly id: number;
}

/** Creates the month when it is new, follows the owner's cap, and locks the row either way. */
const LOCK_MONTH = `
  INSERT INTO marketing.marketing_budget_period (period, cap_vnd, created_at, updated_at)
  VALUES (:month, :capVnd, now(), now())
  ON CONFLICT (period) DO UPDATE SET cap_vnd = EXCLUDED.cap_vnd, updated_at = now()
  RETURNING id, cap_vnd AS "capVnd", reserved_vnd AS "reservedVnd", spent_vnd AS "spentVnd"`;

@Injectable()
export class SequelizeBudgetLedger implements IBudgetLedger {
  constructor(
    private readonly sequelize: Sequelize,
    @Inject(GROWTH_SETTINGS_READER) private readonly settings: IGrowthSettingsReader,
  ) {}

  read(now: Date, transaction: ITransaction): Promise<IMonthlyBudget> {
    return this.lockMonth(businessDay(now), transaction);
  }

  async reserve(entry: IBudgetEntry, now: Date, transaction: ITransaction): Promise<void> {
    const month = await this.lockMonth(businessDay(now), transaction);
    const leftVnd = remainingVnd(month);
    if (entry.amountVnd > leftVnd)
      throw new ConflictError(`${leftVnd} VND are left in the ad budget of this month.`, {
        reason: 'BUDGET_EXCEEDED',
      });
    await this.add(month.id, 'reserve', entry, transaction);
  }

  async release(entry: IBudgetEntry, transaction: ITransaction): Promise<number> {
    const { adRef } = entry;
    const inTransaction = { transaction: toSequelizeTransaction(transaction) };
    const latest = await MarketingBudgetEntryModel.findOne({
      where: { adRef, kind: 'reserve' },
      order: [['id', 'DESC']],
      ...inTransaction,
    });
    if (!latest) return 0;
    await MarketingBudgetPeriodModel.findByPk(latest.periodId, {
      ...inTransaction,
      lock: inTransaction.transaction.LOCK.UPDATE,
    });
    const heldVnd =
      (await this.sum('reserve', adRef, inTransaction.transaction)) -
      (await this.sum('release', adRef, inTransaction.transaction)) -
      (await this.sum('spend', adRef, inTransaction.transaction));
    const amountVnd = Math.min(heldVnd, entry.amountVnd);
    if (amountVnd <= 0) return 0;
    await this.add(latest.periodId, 'release', { ...entry, amountVnd }, transaction);
    return amountVnd;
  }

  spentByAd(adRef: string, transaction: ITransaction): Promise<number> {
    return this.sum('spend', adRef, toSequelizeTransaction(transaction));
  }

  async recordSpend(adRef: string, amountVnd: number, day: string, transaction: ITransaction): Promise<void> {
    const { id } = await this.lockMonth(day, transaction);
    await this.add(id, 'spend', { adRef, amountVnd, agentActionId: null }, transaction);
  }

  private async lockMonth(day: string, transaction: ITransaction): Promise<IPeriodRow> {
    const capVnd = await this.settings.readMonthlyAdCapVnd(transaction);
    const [row] = await this.sequelize.query<IPeriodRow>(LOCK_MONTH, {
      replacements: { month: day.slice(0, 'YYYY-MM'.length), capVnd },
      type: QueryTypes.SELECT,
      transaction: toSequelizeTransaction(transaction),
    });
    if (!row) throw new Error('The month of the ad budget could not be read.');
    return row;
  }

  /** The month is locked. */
  private async add(
    periodId: number,
    kind: BudgetEntryKind,
    { adRef, amountVnd, agentActionId }: IBudgetEntry,
    transaction: ITransaction,
  ): Promise<void> {
    const inTransaction = { transaction: toSequelizeTransaction(transaction) };
    await MarketingBudgetEntryModel.create({ periodId, kind, adRef, amountVnd, agentActionId }, inTransaction);
    const column = kind === 'spend' ? 'spentVnd' : 'reservedVnd';
    await MarketingBudgetPeriodModel.increment(column, {
      by: kind === 'release' ? -amountVnd : amountVnd,
      where: { id: periodId },
      ...inTransaction,
    });
  }

  private async sum(kind: BudgetEntryKind, adRef: string, transaction: Transaction): Promise<number> {
    // PostgreSQL answers a sum as text, and nothing at all without entries.
    const total: unknown = await MarketingBudgetEntryModel.sum('amountVnd', { where: { kind, adRef }, transaction });
    return Number(total ?? 0);
  }
}
