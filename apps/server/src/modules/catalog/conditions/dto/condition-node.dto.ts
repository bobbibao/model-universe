import { z } from 'zod';
import { POSTGRES_INTEGER_MAX } from '#platform/http/request.schema.js';
import { ITEM_TYPES } from '../policies/condition-tree.policy.js';

const name = z.string().trim().min(1).max(120);
const fields = {
  /** `null`: at the top. */
  parentId: z.int().min(1).max(POSTGRES_INTEGER_MAX).nullable().optional(),
  description: z
    .string()
    .trim()
    .max(2000)
    .nullable()
    .transform((text) => (text === '' ? null : text))
    .optional(),
  /** `false`: a group, which nobody can choose. */
  selectable: z.boolean().optional(),
  /** `single`: choices from two branches below it exclude each other. */
  selectionMode: z.enum(['multiple', 'single']).optional(),
  sortOrder: z.int32().optional(),
  itemTypes: z.array(z.enum(ITEM_TYPES)).min(1).max(ITEM_TYPES.length).optional(),
  isActive: z.boolean().optional(),
};

export const createConditionNodeSchema = z.object({
  ...fields,
  nameVi: name,
  /** Left out: the Vietnamese name. */
  nameEn: name.optional(),
  key: z
    .string()
    .regex(/^[a-z][a-z0-9-]{1,99}$/)
    .optional(),
});
export type CreateConditionNodeDto = z.output<typeof createConditionNodeSchema>;

const expectedVersion = z.int().min(0);

/** What is left out stays as it is. */
export const updateConditionNodeSchema = z.object({
  ...fields,
  nameVi: name.optional(),
  nameEn: name.optional(),
  expectedVersion,
  /** Needed to move or retire what products have. */
  confirmImpact: z.boolean().default(false),
});
export type UpdateConditionNodeDto = z.output<typeof updateConditionNodeSchema>;

export const removeConditionNodeSchema = z.object({ expectedVersion: z.coerce.number().pipe(expectedVersion) });
export type RemoveConditionNodeDto = z.output<typeof removeConditionNodeSchema>;

export const conditionNodeResponseSchema = z.object({
  id: z.int(),
  parentId: z.int().nullable(),
  key: z.string(),
  nameVi: z.string(),
  nameEn: z.string(),
  description: z.string().nullable(),
  selectable: z.boolean(),
  selectionMode: z.enum(['multiple', 'single']),
  itemTypes: z.array(z.enum(ITEM_TYPES)),
  sortOrder: z.int(),
  isActive: z.boolean(),
  version: z.int(),
});
export type ConditionNodeDto = z.output<typeof conditionNodeResponseSchema>;
export const conditionTreeResponseSchema = z.array(conditionNodeResponseSchema);

export const adminConditionTreeResponseSchema = z.array(conditionNodeResponseSchema.extend({ productCount: z.int() }));
export type ListedConditionNodeDto = z.output<typeof adminConditionTreeResponseSchema>[number];
