import { z } from 'zod';
import { ACCOUNT_ROLES, ACCOUNT_SCOPES, EMAIL_PATTERN } from '../../domain/accounts/account.entity.js';

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(255)
  .regex(EMAIL_PATTERN, 'Enter a valid email address.');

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
  role: z.enum(ACCOUNT_ROLES),
  commerceScopes: z.array(z.enum(ACCOUNT_SCOPES)),
  isActive: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
