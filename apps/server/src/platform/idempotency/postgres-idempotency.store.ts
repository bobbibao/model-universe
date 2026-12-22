import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  type IdempotencyAcquireResult,
  IdempotencyStorage,
  type IdempotencyStore,
  type IdempotencyStoredPayload,
} from '@nestjs/idempotency';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

interface IStoredRecord {
  readonly fingerprint: string;
  readonly response: IdempotencyStoredPayload | null;
}

/** Keys are chosen by clients and can be longer than an index allows. */
const hashOf = (key: string): string => createHash('sha256').update(key).digest('hex');

/**
 * The table behind `@Idempotent()`: the package ships an in-memory store only. A row is a running request (`owner`) or
 * its stored answer (`response`); once `expires_at` has passed it does not exist.
 */
@Injectable()
export class PostgresIdempotencyStore implements IdempotencyStore {
  constructor(
    private readonly sequelize: Sequelize,
    storage: IdempotencyStorage,
  ) {
    storage.registerSource(this);
  }

  async acquire(key: string, owner: string, fingerprint: string, lockTtl: number): Promise<IdempotencyAcquireResult> {
    for (;;) {
      const hasLock = await this.write(
        `INSERT INTO platform.idempotency_key AS existing (key_hash, owner, fingerprint, expires_at)
         VALUES ($1, $2, $3, now() + $4 * interval '1 millisecond')
         ON CONFLICT (key_hash) DO UPDATE SET owner = EXCLUDED.owner, fingerprint = EXCLUDED.fingerprint, response = NULL,
           expires_at = EXCLUDED.expires_at
         WHERE existing.expires_at <= now()
         RETURNING key_hash`,
        [hashOf(key), owner, fingerprint, lockTtl],
      );
      if (hasLock) return { state: 'acquired' };
      const [found] = await this.sequelize.query<IStoredRecord>(
        'SELECT fingerprint, response FROM platform.idempotency_key WHERE key_hash = $1 AND expires_at > now()',
        { bind: [hashOf(key)], type: QueryTypes.SELECT },
      );
      if (found?.response) return { state: 'completed', fingerprint: found.fingerprint, response: found.response };
      if (found) return { state: 'in-flight', fingerprint: found.fingerprint };
      // Released or expired between the two statements: the key is free again.
    }
  }

  complete(key: string, owner: string, response: IdempotencyStoredPayload, ttl: number): Promise<boolean> {
    return this.write(
      `UPDATE platform.idempotency_key
       SET response = $3::json, owner = NULL, expires_at = now() + $4 * interval '1 millisecond'
       WHERE key_hash = $1 AND owner = $2 AND expires_at > now() RETURNING key_hash`,
      [hashOf(key), owner, JSON.stringify(response), ttl],
    );
  }

  release(key: string, owner: string): Promise<boolean> {
    return this.write(
      'DELETE FROM platform.idempotency_key WHERE key_hash = $1 AND owner = $2 AND expires_at > now() RETURNING key_hash',
      [hashOf(key), owner],
    );
  }

  extend(key: string, owner: string, lockTtl: number): Promise<boolean> {
    return this.write(
      `UPDATE platform.idempotency_key SET expires_at = now() + $3 * interval '1 millisecond'
       WHERE key_hash = $1 AND owner = $2 AND expires_at > now() RETURNING key_hash`,
      [hashOf(key), owner, lockTtl],
    );
  }

  async prune(): Promise<void> {
    await this.sequelize.query('DELETE FROM platform.idempotency_key WHERE expires_at <= now()');
  }

  /** Whether the statement wrote its row. */
  private async write(statement: string, bind: unknown[]): Promise<boolean> {
    const rows = await this.sequelize.query(statement, { bind, type: QueryTypes.SELECT });
    return rows.length > 0;
  }
}
