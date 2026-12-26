import { z } from 'zod';
import type { IGoogleIdentity } from '../../application/google-sign-in/ports/google-identity-provider.interface.js';
import { EMAIL_PATTERN } from '../../domain/accounts/account.entity.js';

export const tokenAnswerSchema = z.object({ id_token: z.string() });

const optionalText = z
  .string()
  .trim()
  .transform((text) => text.slice(0, 255) || null)
  .nullable()
  .catch(null);

/** The claims of a token whose signature is already checked. */
export const identitySchema = z
  .object({
    sub: z.string().min(1).max(255),
    email: z.string().trim().toLowerCase().max(255).regex(EMAIL_PATTERN),
    email_verified: z.literal(true),
    hd: optionalText,
    given_name: optionalText,
    family_name: optionalText,
  })
  .transform(({ sub, email, hd, given_name, family_name }): IGoogleIdentity => ({
    subject: sub,
    email,
    workspaceDomain: hd,
    firstName: given_name,
    lastName: family_name,
  }));
