import { z } from 'zod';
import { personal } from '#platform/http/personal.js';
import { idSchema, pageQueryFields } from '#platform/http/request.schema.js';
import { SHOWN_STATUSES } from '../policies/part-status.policy.js';
import { amountQuerySchema, choicesOf, pageFields, searchSchema } from './fields.js';

const PART_LIST_SORTS = ['newest', 'name', 'price_asc', 'price_desc', 'stock_asc', 'stock_desc'] as const;

export const listPartsSchema = z.object({
  ...pageQueryFields,
  /** Name, SKU, category or any name of a model, with or without marks. */
  q: searchSchema.optional(),
  /** With everything below it. */
  categoryId: choicesOf(idSchema),
  modelId: choicesOf(idSchema),
  conditionId: choicesOf(idSchema),
  status: choicesOf(z.enum(SHOWN_STATUSES)),
  minPriceVnd: amountQuerySchema.optional(),
  maxPriceVnd: amountQuerySchema.optional(),
  isInStock: z.stringbool().optional(),
  sort: z.enum(PART_LIST_SORTS).default('newest'),
});
export type ListPartsDto = z.output<typeof listPartsSchema>;

export const partPageResponseSchema = z.object({
  ...pageFields,
  items: z.array(
    z.object({
      id: z.int(),
      slug: z.string(),
      sku: z.string(),
      name: z.string(),
      imageUrl: z.string(),
      categoryName: z.string(),
      modelNames: z.array(z.string()),
      conditionName: z.string(),
      listPriceVnd: z.int(),
      salePriceVnd: z.int(),
      stock: z.int(),
      costVnd: z.int().nullable(),
      status: z.enum(SHOWN_STATUSES),
      updatedAt: z.iso.datetime(),
    }),
  ),
});
export type PartPageDto = z.output<typeof partPageResponseSchema>;

export const partHistoryQuerySchema = z.object(pageQueryFields);
export const partHistoryResponseSchema = z.object({
  ...pageFields,
  items: z.array(
    z.object({
      id: z.int(),
      action: z.string(),
      actorName: z.string().nullable(),
      /** The fields that changed, with what they were and became; where a part is from can name a person. */
      changes: personal(z.record(z.string(), z.object({ from: z.unknown(), to: z.unknown() }))),
      createdAt: z.iso.datetime(),
    }),
  ),
});
export type PartHistoryDto = z.output<typeof partHistoryResponseSchema>;
