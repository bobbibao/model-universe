import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UnavailableError } from '#common/domain/errors.js';
import type { Env } from '#platform/config/env.schema.js';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** Keeps the secrets of the authenticator apps unreadable in the database and its backups. */
@Injectable()
export class SecretCipher {
  private readonly key: Buffer | undefined;

  constructor(config: ConfigService<Env, true>) {
    const key = config.get('SECOND_FACTOR_KEY', { infer: true });
    this.key = key === undefined ? undefined : Buffer.from(key, 'base64');
  }

  /** `context` belongs to the secret: moved to another person's row, it does not open. */
  encrypt(text: string, context: string): string {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.requireKey(), iv, { authTagLength: TAG_BYTES }).setAAD(
      Buffer.from(context),
    );
    const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64');
  }

  decrypt(stored: string, context: string): string {
    const bytes = Buffer.from(stored, 'base64');
    const decipher = createDecipheriv(ALGORITHM, this.requireKey(), bytes.subarray(0, IV_BYTES), {
      authTagLength: TAG_BYTES,
    })
      .setAAD(Buffer.from(context))
      .setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return Buffer.concat([decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString('utf8');
  }

  private requireKey(): Buffer {
    if (!this.key) {
      throw new UnavailableError('Two-step sign-in is not configured (SECOND_FACTOR_KEY).', {
        reason: 'SECOND_FACTOR_NOT_CONFIGURED',
      });
    }
    return this.key;
  }
}
