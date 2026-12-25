import * as z from 'zod/mini';
import { PASSWORD_MAX, PASSWORD_MIN } from './fields';

interface INewPasswordTexts {
  readonly length: (limits: { readonly min: number; readonly max: number }) => string;
  readonly mismatch: string;
}

export const newPasswordField = (tooShortOrLong: string) =>
  z.string().check(z.minLength(PASSWORD_MIN, tooShortOrLong), z.maxLength(PASSWORD_MAX, tooShortOrLong));

/** A new password, typed twice. */
export const newPasswordSchema = ({ length, mismatch }: INewPasswordTexts) =>
  z
    .object({
      newPassword: newPasswordField(length({ min: PASSWORD_MIN, max: PASSWORD_MAX })),
      repeatPassword: z.string(),
    })
    .check(
      z.refine(({ newPassword, repeatPassword }) => newPassword === repeatPassword, {
        path: ['repeatPassword'],
        error: mismatch,
      }),
    );
