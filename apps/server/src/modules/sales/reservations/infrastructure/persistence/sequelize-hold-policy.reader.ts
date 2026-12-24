import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IHoldPolicy, IHoldPolicyReader } from '../../application/ports/hold-policy.reader.interface.js';

/** Reads, and never writes, the table of policies, until its module answers this. */
@Injectable()
export class SequelizeHoldPolicyReader implements IHoldPolicyReader {
  constructor(private readonly sequelize: Sequelize) {}

  async findLatest(transaction: ITransaction): Promise<IHoldPolicy | null> {
    const [policy] = await this.sequelize.query<IHoldPolicy>(
      `SELECT version, settings ->> 'ruleVersion' AS "ruleVersion" FROM policies.commerce_policy
        WHERE name = 'reservation' ORDER BY version DESC, id DESC LIMIT 1`,
      { type: QueryTypes.SELECT, transaction: toSequelizeTransaction(transaction) },
    );
    return policy ?? null;
  }
}
