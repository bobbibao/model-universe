import { z } from 'zod';
import { lineSchema, MAX_NAME, optionalText } from './fields.js';

export const savePartConditionSchema = z.strictObject({
  name: lineSchema(MAX_NAME),
  nameEn: optionalText(MAX_NAME),
  /** Orders show it as new; anything else is second-hand. */
  isNew: z.boolean(),
  /** Such a part goes on sale only with its defect described. */
  requiresDefect: z.boolean(),
  isActive: z.boolean().default(true),
});
export type SavePartConditionDto = z.output<typeof savePartConditionSchema>;

export const partConditionResponseSchema = z.object({
  id: z.int(),
  key: z.string(),
  name: z.string(),
  nameEn: z.string().nullable(),
  isNew: z.boolean(),
  requiresDefect: z.boolean(),
  isActive: z.boolean(),
});
export type PartConditionDto = z.output<typeof partConditionResponseSchema>;
export const partConditionsResponseSchema = z.array(partConditionResponseSchema);
