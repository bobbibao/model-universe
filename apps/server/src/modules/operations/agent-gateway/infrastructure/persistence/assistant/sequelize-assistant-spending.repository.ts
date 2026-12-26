import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IAssistantSpendingRepository } from '../../../application/assistant/ports/assistant-spending.repository.interface.js';

interface ISpentRow {
  readonly spentVnd: number | null;
}

@Injectable()
export class SequelizeAssistantSpendingRepository implements IAssistantSpendingRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async findSpent(day: string): Promise<number> {
    const [row] = await this.sequelize.query<ISpentRow>(
      'SELECT spent_vnd::float8 AS "spentVnd" FROM agent_gateway.assistant_spending WHERE day = :day',
      { replacements: { day }, type: QueryTypes.SELECT },
    );
    return row?.spentVnd ?? 0;
  }

  async sumSince(day: string): Promise<number> {
    const [row] = await this.sequelize.query<ISpentRow>(
      'SELECT sum(spent_vnd)::float8 AS "spentVnd" FROM agent_gateway.assistant_spending WHERE day >= :day',
      { replacements: { day }, type: QueryTypes.SELECT },
    );
    return row?.spentVnd ?? 0;
  }

  async add(day: string, costVnd: number, transaction: ITransaction): Promise<number> {
    const [row] = await this.sequelize.query<ISpentRow>(
      `INSERT INTO agent_gateway.assistant_spending AS spending (day, spent_vnd, updated_at)
       VALUES (:day, :costVnd, now())
       ON CONFLICT (day) DO UPDATE SET spent_vnd = spending.spent_vnd + EXCLUDED.spent_vnd, updated_at = now()
       RETURNING spent_vnd::float8 AS "spentVnd"`,
      {
        replacements: { day, costVnd },
        type: QueryTypes.SELECT,
        transaction: toSequelizeTransaction(transaction),
      },
    );
    if (!row?.spentVnd) throw new Error('The cost was not saved.');
    return row.spentVnd;
  }
}
