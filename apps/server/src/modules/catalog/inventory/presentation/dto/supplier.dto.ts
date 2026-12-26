import { z } from 'zod';
import { pageQueryFields } from '#platform/http/request.schema.js';
import { SUPPLIER_SORT_KEYS } from '../../application/suppliers/ports/supplier.repository.interface.js';

const MAX_LENGTH = 255;

/** Left out, empty or spaces: none. */
const optionalText = z
  .string()
  .trim()
  .max(MAX_LENGTH)
  .nullable()
  .default(null)
  .transform((text) => (text === '' ? null : text));

export const saveSupplierSchema = z.object({
  name: z.string().trim().min(1).max(MAX_LENGTH),
  contactName: optionalText,
  contactPhone: optionalText.refine((phone) => phone === null || /^\+?[0-9\s.-]{8,15}$/.test(phone), {
    error: 'The phone number is not valid.',
  }),
  contactEmail: optionalText
    .transform((email) => email?.toLowerCase() ?? null)
    .refine((email) => email === null || z.email().safeParse(email).success, {
      error: 'The email address is not valid.',
    }),
  website: optionalText.refine((url) => url === null || z.url({ protocol: /^https?$/ }).safeParse(url).success, {
    error: 'The website starts with http:// or https://.',
  }),
  logo: optionalText,
  isActive: z.boolean().default(true),
});
export type SaveSupplierDto = z.output<typeof saveSupplierSchema>;

export const listSuppliersSchema = z
  .object({
    ...pageQueryFields,
    q: z.string().trim().max(MAX_LENGTH).default(''),
    status: z.enum(['active', 'inactive', 'all']).default('all'),
    sort: z.enum(SUPPLIER_SORT_KEYS).default('id'),
    direction: z.enum(['asc', 'desc']).default('asc'),
  })
  .transform(({ q, status, ...search }) => ({
    ...search,
    text: q === '' ? undefined : q,
    isActive: status === 'all' ? undefined : status === 'active',
  }));
export type ListSuppliersDto = z.output<typeof listSuppliersSchema>;

export const supplierResponseSchema = z.object({
  id: z.int(),
  name: z.string(),
  contactName: z.string().nullable(),
  contactPhone: z.string().nullable(),
  contactEmail: z.string().nullable(),
  website: z.string().nullable(),
  logo: z.string().nullable(),
  isActive: z.boolean(),
  createdAt: z.iso.datetime(),
});

export const supplierPageResponseSchema = z.object({
  items: z.array(supplierResponseSchema),
  page: z.int(),
  perPage: z.int(),
  total: z.int(),
});

export const supplierOptionsResponseSchema = z.array(supplierResponseSchema);
