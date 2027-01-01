import { z } from 'zod';

export const consentSchema = z.object({ analytics: z.boolean(), marketing: z.boolean() });
export type ConsentDto = z.output<typeof consentSchema>;
