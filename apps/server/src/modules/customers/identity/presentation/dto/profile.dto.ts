import { z } from 'zod';
import {
  accountSchema,
  birthDateSchema,
  genderSchema,
  homeAddressSchema,
  nameSchema,
  phoneSchema,
} from './account-fields.js';

export const updateProfileSchema = z.object({
  firstName: nameSchema.optional(),
  lastName: nameSchema.optional(),
  phone: phoneSchema.optional(),
  address: homeAddressSchema.optional(),
  gender: genderSchema.optional(),
  birthDate: birthDateSchema.optional(),
});
export type UpdateProfileDto = z.output<typeof updateProfileSchema>;
export const accountResponseSchema = z.object({ user: accountSchema });

/** Sent while the customer types, so half a phone number is not an error; it is not saved either. */
const typed = z.string().nullish();
export const checkoutContactSchema = z.object({
  phone: typed,
  street: typed,
  ward: typed,
  district: typed,
  city: typed,
});
export type CheckoutContactDto = z.output<typeof checkoutContactSchema>;
export const savedContactResponseSchema = z.object({ saved: z.array(z.enum(['phone', 'address'])) });
