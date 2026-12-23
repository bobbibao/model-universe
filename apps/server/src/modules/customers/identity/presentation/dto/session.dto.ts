import { z } from 'zod';
import { COMMERCE_SCOPES } from '../../domain/account.entity.js';

/** An address nobody can have is a wrong email address or password, like any other. */
export const signInSchema = z.object({
  email: z.string().trim().toLowerCase().max(255),
  password: z.string().max(1024),
});
export type SignInDto = z.output<typeof signInSchema>;

const accountSchema = z.object({
  id: z.int(),
  email: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  phone: z.string().nullable(),
  address: z.string().nullable(),
  gender: z.enum(['M', 'F']).nullable(),
  avatar: z.string().nullable(),
  role: z.enum(['USER', 'STAFF', 'ADMIN']),
  commerceScopes: z.array(z.enum(COMMERCE_SCOPES)),
  isActive: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const signedInResponseSchema = z.object({ user: accountSchema });
export const currentSessionResponseSchema = z.object({ user: accountSchema.nullable() });
