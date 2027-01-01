import { z } from 'zod';
import { emailSchema, newPasswordSchema } from './account-fields.js';

export const forgotPasswordSchema = z.object({ email: emailSchema, locale: z.enum(['vi', 'en']).default('vi') });
export type ForgotPasswordDto = z.output<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({ token: z.string().max(128), password: newPasswordSchema });
export type ResetPasswordDto = z.output<typeof resetPasswordSchema>;

export const changePasswordSchema = z.object({ oldPassword: z.string().max(1024), newPassword: newPasswordSchema });
export type ChangePasswordDto = z.output<typeof changePasswordSchema>;
