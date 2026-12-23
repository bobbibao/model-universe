import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IPointLedger } from '../../application/ports/point-ledger.interface.js';
import type { INewLedgerEntry, IOrderLedgerEntry } from '../../domain/ledger-entry.js';
import { LoyaltyLedgerModel } from './loyalty-ledger.model.js';

@Injectable()
export class SequelizePointLedger implements IPointLedger {
  constructor(private readonly sequelize: Sequelize) {}

  lifetimePoints(userId: number, transaction?: ITransaction): Promise<number> {
    return this.sum('lifetimeDelta', userId, transaction);
  }

  availablePoints(userId: number, transaction?: ITransaction): Promise<number> {
    return this.sum('balanceDelta', userId, transaction);
  }

  async lockMember(userId: number, transaction: ITransaction): Promise<void> {
    await this.sequelize.query(`SELECT pg_advisory_xact_lock(hashtext('loyalty_points'), :userId)`, {
      replacements: { userId },
      transaction: toSequelizeTransaction(transaction),
    });
  }

  async listOrderEntries(userId: number, orderId: number, transaction: ITransaction): Promise<IOrderLedgerEntry[]> {
    const rows = await LoyaltyLedgerModel.findAll({
      where: { userId, kind: { [Op.in]: ['earn', 'reverse'] }, details: { [Op.contains]: { orderId } } },
      order: [['id', 'ASC']],
      transaction: toSequelizeTransaction(transaction),
    });
    return rows.map(({ sourceReference, lifetimeDelta, details }) => ({ sourceReference, lifetimeDelta, details }));
  }

  async add(entry: INewLedgerEntry, transaction: ITransaction): Promise<boolean> {
    const [, isNew] = await LoyaltyLedgerModel.findOrCreate({
      where: { sourceReference: entry.sourceReference },
      defaults: { ...entry },
      transaction: toSequelizeTransaction(transaction),
    });
    return isNew;
  }

  private async sum(column: 'lifetimeDelta' | 'balanceDelta', userId: number, transaction?: ITransaction) {
    // PostgreSQL answers a sum as text, and nothing at all for a member without entries.
    const points: unknown = await LoyaltyLedgerModel.sum(column, {
      where: { userId },
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return Math.max(0, Number(points ?? 0));
  }
}
