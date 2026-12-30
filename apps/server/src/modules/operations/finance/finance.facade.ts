import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IPeriod } from '#common/domain/period.js';
import { type CostCategory, type CostGroup, costGroupOf } from './policies/expense.policy.js';

/** What was paid on one day for one kind of thing; below zero when more came back than went out. */
export interface ISpending {
  readonly day: string;
  readonly group: CostGroup;
  readonly amountVnd: number;
}

@Injectable()
export class FinanceFacade {
  constructor(private readonly sequelize: Sequelize) {}

  /** Money that really left the shop, with what was taken back. */
  async listSpending({ startsAt, endsAt }: Pick<IPeriod, 'startsAt' | 'endsAt'>): Promise<ISpending[]> {
    const rows = await this.sequelize.query<{ day: string; category: CostCategory; amountVnd: number }>(
      `SELECT to_char(incurred_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS day, category_snapshot AS category,
              sum(amount_vnd)::float8 AS "amountVnd"
         FROM finance.finance_expense WHERE incurred_at >= :startsAt AND incurred_at < :endsAt
        GROUP BY 1, 2 ORDER BY 1, 2`,
      { replacements: { startsAt, endsAt }, type: QueryTypes.SELECT },
    );
    return rows.map(({ category, ...row }) => ({ ...row, group: costGroupOf(category) }));
  }
}
