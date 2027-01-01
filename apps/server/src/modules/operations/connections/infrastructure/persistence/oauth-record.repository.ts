import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Op, UniqueConstraintError } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ConnectionEnd } from '../../domain/connection.entity.js';
import { ConnectionModel } from './connection.model.js';
import { OauthRecordModel } from './oauth-record.model.js';

export interface IOauthPayload {
  readonly jti?: string | undefined;
  readonly grantId?: string | undefined;
  /** When it was used, in seconds; only a code or a refresh token is used up. */
  readonly consumed?: unknown;
}

const hashOf = (id: string): string => createHash('sha256').update(id).digest('hex');
const inSeconds = (date: Date): number => Math.floor(date.getTime() / 1000);

const rowOf = (kind: string, id: string, payload: IOauthPayload, seconds: number) => ({
  ...{ kind, idHash: hashOf(id) },
  // The id is the secret, and when it was used has a column of its own.
  payload: Object.fromEntries(Object.entries(payload).filter(([name]) => name !== 'jti' && name !== 'consumed')),
  // Whoever ends the connection ends the grant itself too.
  grantId: kind === 'Grant' ? id : (payload.grantId ?? null),
  expiresAt: new Date(Date.now() + seconds * 1000),
});

/** What the library of the sign-in remembers, under a hash of each id: the ids are the codes and tokens themselves. */
@Injectable()
export class OauthRecordRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async save(kind: string, id: string, payload: IOauthPayload, seconds: number): Promise<void> {
    await OauthRecordModel.upsert(rowOf(kind, id, payload, seconds), {
      fields: ['kind', 'idHash', 'payload', 'grantId', 'expiresAt'],
    });
  }

  /** `false` when it is there already: of two requests at the same moment only one saves it. */
  async saveNew(kind: string, id: string, payload: IOauthPayload, seconds: number): Promise<boolean> {
    try {
      await OauthRecordModel.create(rowOf(kind, id, payload, seconds));
      return true;
    } catch (error) {
      if (error instanceof UniqueConstraintError) return false;
      throw error;
    }
  }

  async find(kind: string, id: string): Promise<IOauthPayload | undefined> {
    const row = await OauthRecordModel.findOne({
      where: { kind, idHash: hashOf(id), expiresAt: { [Op.gt]: new Date() } },
    });
    if (!row) return undefined;
    return { ...row.payload, jti: id, ...(row.consumedAt && { consumed: inSeconds(row.consumedAt) }) };
  }

  /** `false` when it was used already: of two requests at the same moment only one gets it. */
  async consume(kind: string, id: string): Promise<boolean> {
    const [changed] = await OauthRecordModel.update(
      { consumedAt: new Date() },
      { where: { kind, idHash: hashOf(id), consumedAt: null } },
    );
    return changed === 1;
  }

  async remove(kind: string, id: string): Promise<void> {
    await OauthRecordModel.destroy({ where: { kind, idHash: hashOf(id) } });
  }

  /** All codes and tokens of a connection, and the connection. */
  async endGrant(grantId: string): Promise<void> {
    const endReason: ConnectionEnd = 'revoked';
    await this.sequelize.transaction(async (transaction) => {
      await OauthRecordModel.destroy({ where: { grantId }, transaction });
      await ConnectionModel.update(
        { endedAt: new Date(), endReason },
        { where: { grantId, endedAt: null }, transaction },
      );
    });
  }

  async removeExpired(): Promise<void> {
    await OauthRecordModel.destroy({ where: { expiresAt: { [Op.lte]: new Date() } } });
  }
}
