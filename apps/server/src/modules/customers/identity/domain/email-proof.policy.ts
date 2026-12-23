import { createHash, randomBytes, randomInt } from 'node:crypto';

export const SIGN_UP_CODE_MINUTES = 10;
export const SIGN_UP_CODE_MAX_ATTEMPTS = 5;
export const RESET_LINK_MINUTES = 15;
const SIGN_UP_TOKEN_MINUTES = 15;
const RESEND_AFTER_SECONDS = 60;

const minutesFrom = (now: Date, minutes: number): Date => new Date(now.getTime() + minutes * 60_000);

export const signUpCodeExpiry = (now: Date): Date => minutesFrom(now, SIGN_UP_CODE_MINUTES);
export const signUpTokenExpiry = (now: Date): Date => minutesFrom(now, SIGN_UP_TOKEN_MINUTES);
export const resetLinkExpiry = (now: Date): Date => minutesFrom(now, RESET_LINK_MINUTES);

/** How long until another email may go to the same address; 0 when it may now. */
export const secondsUntilResend = (sentAt: Date | undefined, now: Date): number =>
  sentAt ? Math.max(0, Math.ceil(RESEND_AFTER_SECONDS - (now.getTime() - sentAt.getTime()) / 1000)) : 0;

export const createSignUpCode = (): string => randomInt(1_000_000).toString().padStart(6, '0');

/** For the reset link and for finishing a sign-up. */
export const createEmailToken = (): string => randomBytes(32).toString('hex');

/** A token is too long to guess, so a plain hash is enough; a six-digit code is hashed like a password. */
export const hashEmailToken = (token: string): string => createHash('sha256').update(token).digest('hex');
