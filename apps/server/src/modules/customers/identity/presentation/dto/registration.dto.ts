import { z } from 'zod';
import {
  accountSchema,
  birthDateSchema,
  emailSchema,
  genderSchema,
  homeAddressSchema,
  nameSchema,
  newPasswordSchema,
  phoneSchema,
} from './account-fields.js';

export const requestSignUpCodeSchema = z.object({ email: emailSchema });
export type RequestSignUpCodeDto = z.output<typeof requestSignUpCodeSchema>;

/** Anything but six digits is a wrong code like any other. */
export const verifySignUpCodeSchema = z.object({ email: emailSchema, otp: z.string().trim().max(32) });
export type VerifySignUpCodeDto = z.output<typeof verifySignUpCodeSchema>;
export const signUpTokenResponseSchema = z.object({ registrationToken: z.string() });

export const registerSchema = z.object({
  registrationToken: z.string().max(128),
  firstName: nameSchema,
  lastName: nameSchema,
  gender: genderSchema,
  phone: phoneSchema,
  address: homeAddressSchema,
  password: newPasswordSchema,
  birthDate: birthDateSchema.optional(),
  /** Of the member who brought this person. */
  referralCode: z.string().trim().max(32).optional(),
});
export type RegisterDto = z.output<typeof registerSchema>;
export const registeredResponseSchema = z.object({ user: accountSchema });
