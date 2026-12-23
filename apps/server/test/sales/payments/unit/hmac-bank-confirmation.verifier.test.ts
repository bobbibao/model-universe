import { describe, expect, it } from 'vitest';
import { BANK_SIGNING_SECRET, signedConfirmation } from '#test/fakes/bank-confirmation.js';
import { HmacBankConfirmationVerifier } from '#modules/sales/payments/infrastructure/bank/hmac-bank-confirmation.verifier.js';

const verifier = new HmacBankConfirmationVerifier({ signingSecret: BANK_SIGNING_SECRET });
const verify = (fields: object = {}) => {
  const { body, signature } = signedConfirmation(fields);
  return verifier.verify(body, signature);
};
const secondsAgo = (seconds: number) => Math.floor(Date.now() / 1000) - seconds;

describe('HmacBankConfirmationVerifier', () => {
  it('reads a signed confirmation, whatever else and in whatever order the body has', () => {
    const { body, signature } = signedConfirmation({ operationId: 42, reference: ' ft/bank-0001 ' });
    const reordered = { extra: 'ignored', ...Object.fromEntries(Object.entries(body).reverse()) };
    expect(verifier.verify(reordered, signature.toUpperCase())).toEqual({
      refundId: 42,
      isSucceeded: true,
      amountVnd: 200_000,
      accountHash: 'hash',
      externalReference: 'FT/BANK-0001',
      eventId: 'event-1',
    });
    expect(verify({ status: 'FAILED' }).isSucceeded).toBe(false);
  });

  it.each(['operationId', 'amountVnd', 'reference', 'status', 'accountHash', 'timestamp', 'nonce'])(
    'refuses a body whose %s changed after it was signed',
    (field) => {
      const { body, signature } = signedConfirmation({});
      const changed = { ...body, [field]: field === 'timestamp' ? secondsAgo(1) - 1 : 'changed' };
      expect(() => verifier.verify(changed, signature)).toThrow('Invalid bank signature or timestamp.');
    },
  );

  it.each([undefined, '', 'bad', 'z'.repeat(64), '0'.repeat(64)])('refuses the signature %s', (signature) => {
    expect(() => verifier.verify(signedConfirmation({}).body, signature)).toThrow('Invalid bank signature');
  });

  it.each([null, 'text', [], undefined])('refuses the body %o', (body) => {
    expect(() => verifier.verify(body, signedConfirmation({}).signature)).toThrow('Invalid bank signature');
  });

  it('refuses the key of somebody else', () => {
    const { body, signature } = signedConfirmation({}, 'other-'.repeat(8));
    expect(() => verifier.verify(body, signature)).toThrow('Invalid bank signature');
  });

  it('accepts a report for five minutes', () => {
    expect(verify({ timestamp: secondsAgo(295) }).refundId).toBe(1);
    for (const timestamp of [secondsAgo(302), secondsAgo(-302), '1793150000', 1.5, undefined])
      expect(() => verify({ timestamp })).toThrow('Invalid bank signature or timestamp.');
  });

  it.each<object>([
    { operationId: 0 },
    { operationId: 'abc' },
    { amountVnd: 0 },
    { amountVnd: 1.5 },
    { amountVnd: 2_147_483_648 },
    { reference: 'short' },
    { reference: 'has space 1' },
    { nonce: ' ' },
    { nonce: 'n'.repeat(129) },
  ])('refuses signed nonsense: %o', (wrong) => {
    expect(() => verify(wrong)).toThrow('Invalid bank confirmation.');
  });

  it('is unavailable without a key', () => {
    const { body, signature } = signedConfirmation({});
    const unconfigured = new HmacBankConfirmationVerifier({ signingSecret: undefined });
    expect(() => unconfigured.verify(body, signature)).toThrow('not configured');
  });
});
