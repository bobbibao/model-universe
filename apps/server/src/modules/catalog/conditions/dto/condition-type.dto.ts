import { slugify } from '@mu/domain';
import { z } from 'zod';

const MAX_KEY_LENGTH = 40;
const KEY = /^[a-z][a-z0-9-]{1,39}$/;

const description = z
  .string()
  .trim()
  .max(500)
  .nullable()
  .transform((text) => (text === '' ? null : text));

const fields = {
  nameVi: z.string().trim().min(1).max(80),
  nameEn: z.string().trim().min(1).max(80),
  descriptionVi: description.optional(),
  descriptionEn: description.optional(),
  /** Ends the SKU of its products. */
  skuSuffix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{1,8}$/)
    .optional(),
  sortOrder: z.int().min(0).max(10_000).optional(),
  isActive: z.boolean().optional(),
  uniqueUnit: z.boolean().optional(),
  requiresMissingAccessories: z.boolean().optional(),
  requiresDefects: z.boolean().optional(),
};

export const createConditionTypeSchema = z
  .object({
    ...fields,
    /** Left out: made from the English name. It never changes afterwards. */
    key: z.string().trim().optional(),
  })
  .transform(({ key, ...type }) => ({ ...type, key: key ?? slugify(type.nameEn).slice(0, MAX_KEY_LENGTH) }))
  .refine(({ key }) => KEY.test(key), {
    path: ['key'],
    error: 'The key has 2 to 40 characters a-z, 0-9 or "-" and starts with a letter.',
  });
export type CreateConditionTypeDto = z.output<typeof createConditionTypeSchema>;

/** What is left out stays as it is. */
export const updateConditionTypeSchema = z.object({
  ...fields,
  nameVi: fields.nameVi.optional(),
  nameEn: fields.nameEn.optional(),
});
export type UpdateConditionTypeDto = z.output<typeof updateConditionTypeSchema>;

export const conditionTypeKeySchema = z.string().max(MAX_KEY_LENGTH);

export const conditionTypeResponseSchema = z.object({
  key: z.string(),
  nameVi: z.string(),
  nameEn: z.string(),
  descriptionVi: z.string().nullable(),
  descriptionEn: z.string().nullable(),
  skuSuffix: z.string(),
  sortOrder: z.int(),
  isActive: z.boolean(),
  isSystem: z.boolean(),
  uniqueUnit: z.boolean(),
  requiresMissingAccessories: z.boolean(),
  requiresDefects: z.boolean(),
});
export const conditionTypesResponseSchema = z.array(conditionTypeResponseSchema);

export const adminConditionTypesResponseSchema = z.array(conditionTypeResponseSchema.extend({ productCount: z.int() }));
export type ListedConditionTypeDto = z.output<typeof adminConditionTypesResponseSchema>[number];
