import { z } from 'zod';
import { COMMERCE_SCOPES } from '../../domain/account.entity.js';

export const accountIdSchema = z.object({ id: z.coerce.number().int().min(1).max(2_147_483_647) });
export type AccountIdDto = z.output<typeof accountIdSchema>;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(255)
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address.');

/** For a new password; an existing one may be older than this rule. */
export const newPasswordSchema = z.string().min(6).max(128);

export const nameSchema = z.string().trim().min(1).max(255);
export const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9\s.-]{8,15}$/, 'Enter a valid phone number.');
export const homeAddressSchema = z.string().trim().min(4).max(1000);
export const genderSchema = z.enum(['M', 'F']);

export const accountSchema = z.object({
  id: z.int(),
  email: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  phone: z.string().nullable(),
  address: z.string().nullable(),
  gender: genderSchema.nullable(),
  avatar: z.string().nullable(),
  role: z.enum(['USER', 'STAFF', 'ADMIN']),
  commerceScopes: z.array(z.enum(COMMERCE_SCOPES)),
  isActive: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
