import { z } from 'zod';
import { accountSchema } from './account-fields.js';

/** An address nobody can have is a wrong email address or password, like any other. */
export const signInSchema = z.object({
  email: z.string().trim().toLowerCase().max(255),
  password: z.string().max(1024),
});
export type SignInDto = z.output<typeof signInSchema>;

export const signedInResponseSchema = z.object({ user: accountSchema });
export const currentSessionResponseSchema = z.object({ user: accountSchema.nullable() });
