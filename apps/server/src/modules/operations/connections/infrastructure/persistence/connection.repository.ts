import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IConnectionRepository } from '../../application/ports/connection.repository.interface.js';
import type { Audience, ConnectionScope } from '../../domain/connection-scope.js';
import { Connection, type ConnectionEnd, type INewConnection } from '../../domain/connection.entity.js';
import { ConnectionModel } from './connection.model.js';
import { OauthRecordModel } from './oauth-record.model.js';

const USE_PRECISION_MS = 60_000;
const notEnded = () => ({ endedAt: null, expiresAt: { [Op.gt]: new Date() } });

const toConnection = (row: ConnectionModel): Connection => {
  const { grantId, audience, userId, sessionVersion, clientId, returnHost, scopes } = row;
  const { blockedScopes, createdAt, expiresAt, lastUsedAt, endedAt } = row;
  return Connection.restore({
    ...{ id: row.id as number, grantId, audience, userId, sessionVersion, clientId, returnHost, scopes },
    ...{ blockedScopes, createdAt, expiresAt, lastUsedAt, endedAt },
  });
};

@Injectable()
export class ConnectionRepository implements IConnectionRepository {
  async add(connection: INewConnection, transaction: ITransaction): Promise<number | null> {
    const [row] = await ConnectionModel.bulkCreate([{ ...connection }], {
      ignoreDuplicates: true,
      transaction: toSequelizeTransaction(transaction),
    });
    // PostgreSQL gives a skipped row no id.
    return (row?.id as number | null | undefined) ?? null;
  }

  async find(id: number): Promise<Connection | null> {
    const row = await ConnectionModel.findByPk(id);
    return row && toConnection(row);
  }

  async findByGrant(grantId: string): Promise<Connection | null> {
    const row = await ConnectionModel.findOne({ where: { grantId } });
    return row && toConnection(row);
  }

  async listNotEnded(audience: Audience, userId?: number): Promise<Connection[]> {
    const rows = await ConnectionModel.findAll({
      where: { audience, ...notEnded(), ...(userId !== undefined && { userId }) },
      order: [['id', 'DESC']],
    });
    return rows.map(toConnection);
  }

  countPeople(audience: Audience): Promise<number> {
    return ConnectionModel.count({ where: { audience, ...notEnded() }, col: 'userId', distinct: true });
  }

  async end(
    id: number,
    {
      end,
      audience,
      userId,
    }: {
      readonly end: ConnectionEnd;
      readonly audience?: Audience | undefined;
      readonly userId?: number | undefined;
    },
    inTransaction: ITransaction,
  ): Promise<Connection | null> {
    const transaction = toSequelizeTransaction(inTransaction);
    const [, [row]] = await ConnectionModel.update(
      { endedAt: new Date(), endReason: end },
      {
        where: { id, endedAt: null, ...(audience && { audience }), ...(userId !== undefined && { userId }) },
        returning: true,
        transaction,
      },
    );
    if (!row) return null;
    await OauthRecordModel.destroy({ where: { grantId: row.grantId }, transaction });
    return toConnection(row);
  }

  async lock(
    id: number,
    audience: Audience,
    userId: number | undefined,
    inTransaction: ITransaction,
  ): Promise<Connection | null> {
    const transaction = toSequelizeTransaction(inTransaction);
    const row = await ConnectionModel.findOne({
      where: { id, audience, ...notEnded(), ...(userId !== undefined && { userId }) },
      ...{ transaction, lock: transaction.LOCK.UPDATE },
    });
    return row && toConnection(row);
  }

  async block(id: number, scopes: readonly ConnectionScope[], transaction: ITransaction): Promise<void> {
    await ConnectionModel.update(
      { blockedScopes: [...scopes] },
      { where: { id }, transaction: toSequelizeTransaction(transaction) },
    );
  }

  async markUsed(id: number, now: Date): Promise<void> {
    const before = new Date(now.getTime() - USE_PRECISION_MS);
    await ConnectionModel.update(
      { lastUsedAt: now },
      { where: { id, lastUsedAt: { [Op.or]: [{ [Op.is]: null }, { [Op.lt]: before }] } } },
    );
  }
}
