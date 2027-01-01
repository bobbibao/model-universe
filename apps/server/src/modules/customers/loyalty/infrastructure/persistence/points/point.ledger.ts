import { Injectable } from '@nestjs/common';
import { Op, QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IFriendsBrought, IPointLedger } from '../../../application/points/point-ledger.interface.js';
import type { ICheckIn } from '../../../domain/points/daily-games.policy.js';
import type { ILedgerEntry, INewLedgerEntry, IOrderLedgerEntry } from '../../../domain/points/ledger-entry.js';
import type { ILedgerTotals } from '../../../domain/points/member-balances.js';
import { LoyaltyLedgerModel } from './loyalty-ledger.model.js';

const toEntry = (row: LoyaltyLedgerModel): ILedgerEntry => ({
  id: row.id as number,
  userId: row.userId,
  actorUserId: row.actorUserId,
  sourceReference: row.sourceReference,
  kind: row.kind,
  balanceDelta: row.balanceDelta,
  lifetimeDelta: row.lifetimeDelta,
  usedDelta: row.usedDelta,
  policyVersion: row.policyVersion,
  reason: row.reason,
  details: row.details,
  createdAt: row.createdAt as Date,
});

@Injectable()
export class PointLedger implements IPointLedger {
  constructor(private readonly sequelize: Sequelize) {}

  lifetimePoints(userId: number, transaction?: ITransaction): Promise<number> {
    return this.sum('lifetimeDelta', userId, transaction);
  }

  availablePoints(userId: number, transaction?: ITransaction): Promise<number> {
    return this.sum('balanceDelta', userId, transaction);
  }

  async totals(userId: number): Promise<ILedgerTotals> {
    const [totals] = await this.sequelize.query<ILedgerTotals>(
      `SELECT coalesce(sum(balance_delta), 0)::float8 AS balance, coalesce(sum(lifetime_delta), 0)::float8 AS lifetime,
              coalesce(sum(used_delta), 0)::float8 AS used
         FROM loyalty.loyalty_ledger WHERE user_id = :userId`,
      { replacements: { userId }, type: QueryTypes.SELECT },
    );
    return totals ?? { balance: 0, lifetime: 0, used: 0 };
  }

  async listLatest(userId: number, limit: number): Promise<ILedgerEntry[]> {
    return (await LoyaltyLedgerModel.findAll({ where: { userId }, order: [['id', 'DESC']], limit })).map(toEntry);
  }

  async listGained(userId: number, since: Date, limit: number): Promise<ILedgerEntry[]> {
    const rows = await LoyaltyLedgerModel.findAll({
      where: {
        userId,
        kind: ['earn', 'historical', 'adjust'],
        balanceDelta: { [Op.gt]: 0 },
        createdAt: { [Op.gt]: since },
      },
      order: [['id', 'DESC']],
      limit,
    });
    return rows.map(toEntry);
  }

  async lastCheckIn(userId: number, transaction?: ITransaction): Promise<ICheckIn | null> {
    const [last] = await this.sequelize.query<ICheckIn>(
      `SELECT details->>'date' AS date, (details->>'day')::int AS streak FROM loyalty.loyalty_ledger
        WHERE user_id = :userId AND kind = 'checkin' ORDER BY details->>'date' DESC LIMIT 1`,
      {
        replacements: { userId },
        type: QueryTypes.SELECT,
        transaction: transaction ? toSequelizeTransaction(transaction) : null,
      },
    );
    return last ?? null;
  }

  async listExisting(sourceReferences: readonly string[]): Promise<ReadonlySet<string>> {
    const rows = await LoyaltyLedgerModel.findAll({
      attributes: ['sourceReference'],
      where: { sourceReference: [...sourceReferences] },
    });
    return new Set(rows.map(({ sourceReference }) => sourceReference));
  }

  async pointsFrom(sourceReferences: readonly string[]): Promise<ReadonlyMap<string, number>> {
    const rows = await LoyaltyLedgerModel.findAll({
      attributes: ['sourceReference', 'balanceDelta'],
      where: { sourceReference: [...sourceReferences] },
    });
    return new Map(rows.map(({ sourceReference, balanceDelta }) => [sourceReference, balanceDelta]));
  }

  async friendsBrought(userId: number, since?: Date, transaction?: ITransaction): Promise<IFriendsBrought> {
    const [row] = await this.sequelize.query<IFriendsBrought>(
      `SELECT count(*)::int AS friends, coalesce(sum(balance_delta), 0)::int AS points FROM loyalty.loyalty_ledger
        WHERE user_id = :userId AND source_reference LIKE 'referral:friend:%' AND created_at >= :since`,
      {
        replacements: { userId, since: since ?? new Date(0) },
        type: QueryTypes.SELECT,
        transaction: transaction ? toSequelizeTransaction(transaction) : null,
      },
    );
    return row ?? { friends: 0, points: 0 };
  }

  async find(sourceReference: string, transaction: ITransaction): Promise<ILedgerEntry | null> {
    const row = await LoyaltyLedgerModel.findOne({
      where: { sourceReference },
      transaction: toSequelizeTransaction(transaction),
    });
    return row && toEntry(row);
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
