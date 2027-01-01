import { z } from 'zod';
import { COST_BASES, COST_CATEGORIES, MAX_COST_VND } from '../policies/expense.policy.js';

const costTypeFields = {
  name: z.string().trim().min(1).max(100),
  category: z.enum(COST_CATEGORIES),
  basis: z.enum(COST_BASES),
  unit: z.string().trim().min(1).max(30),
  /** The usual price of one unit; an expense may differ. */
  unitCostVnd: z.int().min(0).max(MAX_COST_VND),
  isActive: z.boolean(),
};
/** The version the admin saw: a change somebody else made since is not overwritten. */
const expectedVersion = z.int().min(1);

export const createCostTypeSchema = z.object(costTypeFields);
export type CreateCostTypeDto = z.output<typeof createCostTypeSchema>;

export const updateCostTypeSchema = z.object({ ...costTypeFields, expectedVersion });
export type UpdateCostTypeDto = z.output<typeof updateCostTypeSchema>;

export const removeCostTypeSchema = z.object({ expectedVersion });
export type RemoveCostTypeDto = z.output<typeof removeCostTypeSchema>;

export const costTypeResponseSchema = z.object({
  id: z.int(),
  name: z.string(),
  category: z.enum(COST_CATEGORIES),
  basis: z.enum(COST_BASES),
  unit: z.string(),
  unitCostVnd: z.int(),
  isActive: z.boolean(),
  version: z.int(),
});
export type CostTypeDto = z.output<typeof costTypeResponseSchema>;
export const costTypesResponseSchema = z.array(costTypeResponseSchema);

export const removedCostTypeResponseSchema = z.object({ removed: z.literal(true) });
