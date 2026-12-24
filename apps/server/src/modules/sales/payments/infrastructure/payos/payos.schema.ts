import { z } from 'zod';
import type {
  IProviderLink,
  IProviderPayment,
  IProviderTransaction,
} from '../../application/ports/payment-gateway.interface.js';
import type { IPaymentLinkDetails } from '../../domain/payment-link.entity.js';

/** Banks leave some of these out, or empty. */
const optionalText = z
  .string()
  .nullish()
  .transform((text) => {
    const trimmed = text?.trim().slice(0, 255);
    return trimmed === '' || trimmed === undefined ? null : trimmed;
  });

/** payOS names the paying account in the same way in its webhook and in its status answer. */
const transactionSchema = z.object({
  reference: z.string(),
  amount: z.number(),
  counterAccountBankId: optionalText,
  counterAccountBankName: optionalText,
  counterAccountNumber: optionalText,
  counterAccountName: optionalText,
});

/** A transaction without a reference or a whole amount cannot be refunded to its source, so it is left out. */
const toTransactions = (transactions: readonly z.output<typeof transactionSchema>[]): IProviderTransaction[] =>
  transactions
    .filter(({ reference, amount }) => reference !== '' && Number.isSafeInteger(amount) && amount > 0)
    .map((transaction) => ({
      reference: transaction.reference.slice(0, 255),
      amountVnd: transaction.amount,
      bankBin: transaction.counterAccountBankId,
      bankName: transaction.counterAccountBankName,
      accountNumber: transaction.counterAccountNumber,
      accountName: transaction.counterAccountName,
    }));

export const createdLinkSchema = z
  .object({
    paymentLinkId: z.string().min(1),
    checkoutUrl: z.url({ protocol: /^https?$/ }),
    qrCode: z.string().min(1).nullable().catch(null),
    bin: optionalText,
    accountNumber: optionalText,
    accountName: optionalText,
  })
  .transform(({ paymentLinkId, checkoutUrl, qrCode, bin, accountNumber, accountName }): IPaymentLinkDetails => ({
    providerLinkId: paymentLinkId,
    checkoutUrl,
    qrCode,
    bankBin: bin,
    accountNumber,
    accountName,
  }));

export const linkStatusSchema = z
  .object({
    orderCode: z.int().positive(),
    status: z.enum(['PENDING', 'CANCELLED', 'UNDERPAID', 'PAID', 'EXPIRED', 'PROCESSING', 'FAILED']),
    amountPaid: z.int().nonnegative(),
    transactions: z.array(transactionSchema),
  })
  .transform(({ orderCode, status, amountPaid, transactions }): IProviderLink => ({
    providerOrderCode: orderCode,
    status,
    amountVnd: amountPaid,
    transactions: toTransactions(transactions),
    verifiedBy: 'payos_api',
  }));

export const webhookPaymentSchema = transactionSchema
  .extend({ orderCode: z.int().positive(), amount: z.int().positive() })
  .transform(({ orderCode, ...transaction }): IProviderPayment => ({
    providerOrderCode: orderCode,
    amountVnd: transaction.amount,
    transactions: toTransactions([transaction]),
    verifiedBy: 'payos_webhook',
  }));
