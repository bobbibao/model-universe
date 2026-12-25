import { z } from 'zod';
import { pageQueryFields } from '#platform/http/request.schema.js';

const MAX_FIELD_LENGTH = 120;
const emptyToNull = (value: string | null | undefined): string | null => (value === '' ? null : (value ?? null));

export const sendContactSchema = z.object({
  name: z.string().trim().min(1).max(MAX_FIELD_LENGTH),
  email: z.string().trim().toLowerCase().max(255).pipe(z.email()),
  phone: z
    .string()
    .trim()
    .regex(/^(\+?[0-9\s.-]{8,15})?$/, 'Enter a valid phone number.')
    .nullish()
    .transform(emptyToNull),
  company: z.string().trim().max(MAX_FIELD_LENGTH).nullish().transform(emptyToNull),
  message: z.string().trim().min(10).max(2000),
});
export type SendContactDto = z.output<typeof sendContactSchema>;

const statusSchema = z.enum(['NEW', 'HANDLED']);

export const listContactsSchema = z.object({
  ...pageQueryFields,
  /** Part of the name, email address, phone or message. */
  q: z.string().trim().max(150).default(''),
  status: statusSchema.optional(),
});
export type ListContactsDto = z.output<typeof listContactsSchema>;

export const setContactStatusSchema = z.object({ status: statusSchema });
export type SetContactStatusDto = z.output<typeof setContactStatusSchema>;

export const contactResponseSchema = z.object({
  id: z.int(),
  name: z.string(),
  email: z.string(),
  phone: z.string().nullable(),
  company: z.string().nullable(),
  message: z.string(),
  status: statusSchema,
  createdAt: z.iso.datetime(),
});
export type ContactDto = z.output<typeof contactResponseSchema>;

export const contactPageResponseSchema = z.object({
  items: z.array(contactResponseSchema),
  page: z.int(),
  perPage: z.int(),
  total: z.int(),
});
