import { MEETING_SLOTS } from '@mu/domain';
import { z } from 'zod';
import { vndSchema } from '#platform/http/request.schema.js';
import { externalReferenceSchema } from '../../../payments/index.js';

const MAX_NOTE_LENGTH = 500;
const MAX_REASON_LENGTH = 1000;

/** Also part of a checkout. */
export const meetingWishSchema = z.object({
  /** In Vietnam. */
  date: z.iso.date(),
  slot: z.enum(MEETING_SLOTS),
  note: z
    .string()
    .trim()
    .max(MAX_NOTE_LENGTH)
    .nullish()
    .transform((note) => (note === '' ? null : (note ?? null))),
});
export type MeetingWishDto = z.output<typeof meetingWishSchema>;

export const confirmMeetingSchema = z.object({
  address: z.string().trim().min(4).max(500),
  /** When the customer comes. */
  at: z.iso.datetime({ offset: true }),
});
export type ConfirmMeetingDto = z.output<typeof confirmMeetingSchema>;

export const missedMeetingSchema = z.object({ reason: z.string().trim().min(1).max(MAX_REASON_LENGTH) });
export type MissedMeetingDto = z.output<typeof missedMeetingSchema>;

export const handOverSchema = z
  .object({
    handoverCode: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Enter the six digits the customer shows.'),
    /** The customer checked the products and how many there are. */
    itemsChecked: z.literal(true),
    paymentMethod: z.enum(['cash', 'transfer']).default('cash'),
    amountVnd: vndSchema.nullable().default(null),
    /** Staff counted the cash, or saw the transfer on the bank statement. */
    moneyVerified: z.boolean().default(false),
    /** Of a transfer. */
    externalReference: externalReferenceSchema.nullable().default(null),
    note: z.string().trim().min(1).max(MAX_NOTE_LENGTH).nullable().default(null),
  })
  .refine(({ amountVnd, moneyVerified }) => amountVnd === null || moneyVerified, {
    path: ['moneyVerified'],
    error: 'Count the money or look the transfer up first.',
  });
export type HandOverDto = z.output<typeof handOverSchema>;
