import { z } from 'zod';
import type { IProviderPayout } from '../../domain/payout.js';
import { PAYOUT_STATES } from '../../domain/payout.js';

/** It becomes a part of the bank reference in the ledgers. */
const id = z.string().regex(/^[\w.-]{1,100}$/);

export const payoutSchema = z
  .object({
    id,
    referenceId: z.string(),
    transactions: z.array(
      z.object({
        id,
        referenceId: z.string(),
        amount: z.number(),
        toBin: z.string(),
        toAccountNumber: z.string(),
        state: z.enum(PAYOUT_STATES),
      }),
    ),
  })
  .transform(({ id, referenceId, transactions }): IProviderPayout => ({
    providerId: id,
    referenceId,
    transfers: transactions.map((transaction) => ({
      transactionId: transaction.id,
      referenceId: transaction.referenceId,
      amountVnd: transaction.amount,
      bankBin: transaction.toBin,
      accountNumber: transaction.toAccountNumber,
      state: transaction.state,
    })),
  }));
