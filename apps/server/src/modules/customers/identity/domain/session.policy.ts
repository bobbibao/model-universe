import { createHash, randomBytes } from 'node:crypto';

const LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

/** `shop` sessions act as a customer, whatever the role of the account; only `admin` sessions carry the role. */
export type SessionAudience = 'shop' | 'admin';

export const createSessionToken = (): string => randomBytes(32).toString('base64url');

/** Only the hash is stored, so a copy of the table signs nobody in. */
export const hashSessionToken = (token: string): string => createHash('sha256').update(token).digest('hex');

export const sessionExpiry = (now: Date): Date => new Date(now.getTime() + LIFETIME_MS);
