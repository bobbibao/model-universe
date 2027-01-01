import { describe, expect, it } from 'vitest';
import {
  assertReferral,
  referralCodeOf,
  referrerIdOf,
} from '#modules/customers/loyalty/domain/points/referral.policy.js';

const NOW = new Date('2026-12-31T03:00:00Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000);

describe('the code of a member', () => {
  it('names the account and no other one, however it is typed', () => {
    const ids = [1, 2, 3, 57, 12_345, 887_503_682, 2_147_483_647];
    for (const id of ids) expect(referrerIdOf(` ${referralCodeOf(id).toLowerCase()} `)).toBe(id);
    expect(new Set(Array.from({ length: 5000 }, (_, id) => referralCodeOf(id + 1))).size).toBe(5000);
    expect(referralCodeOf(1)).toMatch(/^[A-HJKMNP-Z2-9]{7}$/);
  });

  it('is nothing else', () => {
    expect(['', 'ABC', 'ABCDEFGH', 'AAAAAA0', 'ÂBCDEFG'].map(referrerIdOf)).toEqual([null, null, null, null, null]);
  });
});

describe('who may enter a code', () => {
  const refusalOf = (id: number, createdAt: Date, referrerId: number, signUpCode: string | null = null) => {
    try {
      assertReferral({ id, createdAt, signUpCode }, referrerId, NOW);
      return null;
    } catch (error) {
      return (error as { reason: string }).reason;
    }
  };

  it('is a new account, with the code of an older one', () => {
    expect(refusalOf(9, daysAgo(7), 3)).toBeNull();
    expect(refusalOf(9, daysAgo(7.1), 3)).toBe('REFERRAL_TOO_LATE');
    expect(refusalOf(9, daysAgo(1), 9)).toBe('REFERRAL_OWN');
    expect(refusalOf(9, daysAgo(1), 10)).toBe('REFERRAL_NOT_OLDER');
    // The code of the sign-up form stands: the same one is fine, another one is not.
    expect(refusalOf(9, daysAgo(1), 3, referralCodeOf(3))).toBeNull();
    expect(refusalOf(9, daysAgo(1), 3, referralCodeOf(4))).toBe('REFERRAL_USED');
  });
});
