import { createHmac } from 'node:crypto';

export const BANK_SIGNING_SECRET = 'test-'.repeat(8);

/** A confirmation as the bank adapter of the first shop sends it, signed over the same bytes. */
export const signedConfirmation = (fields: object, signingSecret = BANK_SIGNING_SECRET) => {
  const body = {
    operationId: 1,
    amountVnd: 200_000,
    reference: 'BANK-REF-0001',
    status: 'SUCCEEDED',
    accountHash: 'hash',
    timestamp: Math.floor(Date.now() / 1000),
    nonce: 'event-1',
    ...fields,
  };
  return { body, signature: createHmac('sha256', signingSecret).update(JSON.stringify(body)).digest('hex') };
};
