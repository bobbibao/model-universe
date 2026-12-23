import { createHmac, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { InvalidRequestError, UnavailableError } from '#common/domain/errors.js';
import type {
  IBankConfirmation,
  IBankConfirmationVerifier,
} from '../../application/ports/bank-confirmation.verifier.interface.js';
import { InvalidPaymentSignatureError } from '../../domain/invalid-payment-signature.error.js';
import { BANK_CONFIRMATION_OPTIONS, type IBankConfirmationOptions } from './bank-confirmation-options.interface.js';

const MAX_AGE_MS = 5 * 60_000;
/** The adapter signs the JSON of exactly these fields in this order. */
const SIGNED_FIELDS = ['operationId', 'amountVnd', 'reference', 'status', 'accountHash', 'timestamp', 'nonce'] as const;

const bodySchema = z.record(z.string(), z.unknown());
const confirmationSchema = z
  .object({
    operationId: z.coerce.number().int().positive(),
    amountVnd: z.int32().positive(),
    reference: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9:_./-]{8,128}$/),
    status: z.string(),
    accountHash: z.string(),
    nonce: z.string().trim().min(1).max(128),
  })
  .transform(({ operationId, amountVnd, reference, status, accountHash, nonce }) => ({
    refundId: operationId,
    isSucceeded: status === 'SUCCEEDED',
    amountVnd,
    accountHash,
    externalReference: reference,
    eventId: nonce,
  }));

@Injectable()
export class HmacBankConfirmationVerifier implements IBankConfirmationVerifier {
  constructor(@Inject(BANK_CONFIRMATION_OPTIONS) private readonly options: IBankConfirmationOptions) {}

  verify(body: unknown, signature = ''): IBankConfirmation {
    const { signingSecret } = this.options;
    if (!signingSecret) throw new UnavailableError('The bank confirmation adapter is not configured.');
    const received = bodySchema.catch({}).parse(body);
    const signed = JSON.stringify(Object.fromEntries(SIGNED_FIELDS.map((field) => [field, received[field]])));
    if (!this.isSigned(signed, signature, signingSecret) || !this.isRecent(received.timestamp))
      throw new InvalidPaymentSignatureError('Invalid bank signature or timestamp.');
    const { data, error } = confirmationSchema.safeParse(received);
    if (error) throw new InvalidRequestError('Invalid bank confirmation.', { cause: error });
    return data;
  }

  private isSigned(signed: string, signature: string, signingSecret: string): boolean {
    const expected = createHmac('sha256', signingSecret).update(signed).digest();
    const received = Buffer.from(/^[a-f0-9]{64}$/i.test(signature) ? signature : '', 'hex');
    return received.length === expected.length && timingSafeEqual(received, expected);
  }

  private isRecent(timestamp: unknown): boolean {
    return Number.isSafeInteger(timestamp) && Math.abs(Date.now() - Number(timestamp) * 1000) <= MAX_AGE_MS;
  }
}
