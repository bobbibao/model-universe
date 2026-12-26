import { z } from 'zod';
import { ACCOUNT_SCOPES } from '../../domain/accounts/account.entity.js';
import { accountSchema } from './account-fields.js';
import { signInSchema } from './session.dto.js';

/** Six digits of the app, or a recovery code. */
const codeSchema = z.string().trim().max(32);

export const signInAdminSchema = signInSchema.extend({ code: codeSchema.optional() });
export type SignInAdminDto = z.output<typeof signInAdminSchema>;
export const signedInAdminResponseSchema = z.object({ user: accountSchema });

export const secondFactorSetupResponseSchema = z.object({ secret: z.string(), uri: z.string() });

export const confirmSecondFactorSchema = signInSchema.extend({ code: codeSchema });
export type ConfirmSecondFactorDto = z.output<typeof confirmSecondFactorSchema>;
export const confirmedSecondFactorResponseSchema = z.object({
  user: accountSchema,
  recoveryCodes: z.array(z.string()),
});

export const currentAdminResponseSchema = z.object({
  user: accountSchema.nullable(),
  isOwner: z.boolean(),
  scopes: z.array(z.enum(ACCOUNT_SCOPES)),
});

export const stepUpSchema = signInSchema.pick({ password: true });
export type StepUpDto = z.output<typeof stepUpSchema>;
export const steppedUpResponseSchema = z.object({ steppedUpAt: z.iso.datetime(), validSeconds: z.int() });
