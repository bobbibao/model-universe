import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IPointLedger } from '../../application/ports/point-ledger.interface.js';
import { LoyaltyLedgerModel } from './loyalty-ledger.model.js';

@Injectable()
export class SequelizePointLedger implements IPointLedger {
  async lifetimePoints(userId: number, transaction?: ITransaction): Promise<number> {
    // PostgreSQL answers a sum as text, and nothing at all for a member without entries.
    const points: unknown = await LoyaltyLedgerModel.sum('lifetimeDelta', {
      where: { userId },
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return Math.max(0, Number(points ?? 0));
  }
}
