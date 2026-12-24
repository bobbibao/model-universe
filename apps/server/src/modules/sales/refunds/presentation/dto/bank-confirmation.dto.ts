import { z } from 'zod';

/** `replay` marks a confirmation the shop already had. */
export const bankConfirmationResponseSchema = z.object({
  recorded: z.literal(true),
  replay: z.literal(true).optional(),
});
export type BankConfirmationResponseDto = z.output<typeof bankConfirmationResponseSchema>;
