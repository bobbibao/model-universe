import { Injectable } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IScopeChange, IScopeHistory } from '../../application/ports/scope-history.interface.js';

/** Writes the table of the policies module until that module offers a facade. */
@Injectable()
export class SequelizeScopeHistory implements IScopeHistory {
  constructor(private readonly sequelize: Sequelize) {}

  async add(change: IScopeChange, transaction: ITransaction): Promise<void> {
    const { userId, scopes, previousScopes, assignedByUserId, reason } = change;
    await this.sequelize.query(
      `INSERT INTO policies.commerce_policy (name, version, settings, approved_by_user_id, reason, created_at)
       SELECT :name, coalesce(max(version), 0) + 1, CAST(:settings AS jsonb), :assignedByUserId, :reason, now()
       FROM policies.commerce_policy WHERE name = :name`,
      {
        replacements: {
          name: `staff_access:${userId}`,
          settings: JSON.stringify({ scopes, previousScopes }),
          assignedByUserId,
          reason,
        },
        transaction: toSequelizeTransaction(transaction),
      },
    );
  }
}
