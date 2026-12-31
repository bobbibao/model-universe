import { REFERRAL_ENTRY_DAYS, REFERRAL_LIMIT_DAYS, REFERRAL_POINTS } from '@mu/domain';
import { ConflictError } from '#common/domain/errors.js';
import type { INewLedgerEntry } from './ledger-entry.js';

const DAY_MS = 86_400_000;

// A code is the number of the account, scrambled over all codes of this length. So nobody has to store it, and as good
// as every mistyped one belongs to nobody. It is no secret: who knows a code can only give its member points.
/** Without the letters and digits that look alike. */
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** So many that every account the database can hold has its own. */
const LENGTH = 7;
const BASE = BigInt(LETTERS.length);
const CODES = BASE ** BigInt(LENGTH);
/** The largest number the database gives an account. */
const MAX_ACCOUNT_ID = 2_147_483_647;
/** `FACTOR * INVERSE` is 1 modulo `CODES`. */
const FACTOR = 618_033_989n;
const OFFSET = 271_828_183n;

const inverseOf = (value: bigint, modulus: bigint): bigint => {
  let [previous, rest, coefficient, next] = [value, modulus, 1n, 0n];
  while (rest !== 0n) {
    const quotient = previous / rest;
    [previous, rest] = [rest, previous - quotient * rest];
    [coefficient, next] = [next, coefficient - quotient * next];
  }
  return ((coefficient % modulus) + modulus) % modulus;
};
const INVERSE = inverseOf(FACTOR, CODES);

/** What a member gives to friends. */
export const referralCodeOf = (userId: number): string => {
  let left = (BigInt(userId) * FACTOR + OFFSET) % CODES;
  let code = '';
  for (let position = 0; position < LENGTH; position++) {
    code = LETTERS.charAt(Number(left % BASE)) + code;
    left /= BASE;
  }
  return code;
};

/** The account a code names, whether it exists or not; `null` for anything that is no code. */
export const referrerIdOf = (code: string): number | null => {
  const letters = code.trim().toUpperCase();
  if (letters.length !== LENGTH) return null;
  let value = 0n;
  for (const letter of letters) {
    const digit = LETTERS.indexOf(letter);
    if (digit < 0) return null;
    value = value * BASE + BigInt(digit);
  }
  const userId = Number((((value - OFFSET + CODES) % CODES) * INVERSE) % CODES);
  return userId > 0 && userId <= MAX_ACCOUNT_ID ? userId : null;
};

/** Once per new account, whoever brought it. */
export const welcomeReference = (userId: number): string => `referral:welcome:${userId}`;

export const isNewAccount = (createdAt: Date, now: Date): boolean =>
  now.getTime() - createdAt.getTime() <= REFERRAL_ENTRY_DAYS * DAY_MS;

/** The friends since then count for the limit. */
export const referralLimitStart = (now: Date): Date => new Date(now.getTime() - REFERRAL_LIMIT_DAYS * DAY_MS);

/** The code of the sign-up form comes first, also while its points are still on their way. */
const isOtherCodeTaken = (signUpCode: string | null, referrerId: number): boolean =>
  signUpCode !== null && signUpCode !== '' && referrerIdOf(signUpCode) !== referrerId;

/** Throws when this account cannot use the code of that one. */
export const assertReferral = (
  newcomer: { readonly id: number; readonly createdAt: Date; readonly signUpCode: string | null },
  referrerId: number,
  now: Date,
): void => {
  if (referrerId === newcomer.id) throw new ConflictError('This is your own code.', { reason: 'REFERRAL_OWN' });
  // Two friends cannot bring each other.
  if (referrerId > newcomer.id)
    throw new ConflictError('The member of this code came after you.', { reason: 'REFERRAL_NOT_OLDER' });
  if (isOtherCodeTaken(newcomer.signUpCode, referrerId))
    throw new ConflictError('This account entered a code already.', { reason: 'REFERRAL_USED' });
  if (!isNewAccount(newcomer.createdAt, now))
    throw new ConflictError('Only a new account can enter a code.', { reason: 'REFERRAL_TOO_LATE' });
};

const entryFor = (
  userId: number,
  policyVersion: number,
  entry: Pick<INewLedgerEntry, 'sourceReference' | 'balanceDelta' | 'reason' | 'details'>,
): INewLedgerEntry => ({
  ...entry,
  userId,
  actorUserId: userId,
  kind: 'earn',
  // To spend; a tier is for what somebody buys.
  lifetimeDelta: 0,
  usedDelta: 0,
  policyVersion,
});

export const welcomeEntry = (userId: number, policyVersion: number): INewLedgerEntry =>
  entryFor(userId, policyVersion, {
    sourceReference: welcomeReference(userId),
    balanceDelta: REFERRAL_POINTS.newcomer,
    reason: `Thưởng +${REFERRAL_POINTS.newcomer} điểm cho việc nhập mã giới thiệu của bạn bè.`,
    details: { action: 'referral_welcome' },
  });

export const referrerEntry = (referrerId: number, newcomerId: number, policyVersion: number): INewLedgerEntry =>
  entryFor(referrerId, policyVersion, {
    // The member can read the entry: the code tells the shop who the friend is, a number would tell everybody.
    sourceReference: `referral:friend:${referralCodeOf(newcomerId)}`,
    balanceDelta: REFERRAL_POINTS.referrer,
    reason: `Thưởng +${REFERRAL_POINTS.referrer} điểm vì một người bạn đã đăng ký bằng mã giới thiệu của bạn.`,
    details: { action: 'referral_friend' },
  });
