import { z } from 'zod';

const isoTime = z.iso.datetime();

export const paymentLinkResponseSchema = z.object({
  checkoutUrl: z.url(),
  amountVnd: z.int(),
  expiresAt: isoTime,
  serverTime: isoTime,
  qrCode: z.string().nullable(),
  bankBin: z.string().nullable(),
  accountNumber: z.string().nullable(),
  accountName: z.string().nullable(),
  description: z.string(),
});

export const paymentStatusResponseSchema = z.object({
  onlinePayment: z.boolean(),
  paid: z.boolean(),
  prepaidVnd: z.int(),
  upfrontDueVnd: z.int(),
  paymentDueAt: isoTime,
  link: paymentLinkResponseSchema.nullable(),
  receivingAccount: z.object({ bankName: z.string(), accountNumber: z.string(), accountHolder: z.string() }).nullable(),
});

export const webhookResponseSchema = z.object({ recorded: z.boolean() });
export type WebhookResponseDto = z.output<typeof webhookResponseSchema>;
