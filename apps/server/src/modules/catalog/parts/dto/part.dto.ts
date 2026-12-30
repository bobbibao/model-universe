import { z } from 'zod';
import { personal } from '#platform/http/personal.js';
import { vndSchema } from '#platform/http/request.schema.js';
import { MAX_STOCK, STOCK_SOURCES } from '../../inventory/index.js';
import { COMPATIBILITY_STATUSES, DEFECT_SEVERITIES } from '../policies/part-sheet.js';
import { PART_STATUSES, SHOWN_STATUSES } from '../policies/part-status.policy.js';
import {
  bodyIdSchema,
  lineSchema,
  MAX_IMAGES,
  MAX_NAME,
  MAX_TEXT,
  optionalText,
  pictureUrlSchema,
  priceSchema,
} from './fields.js';

const MAX_EXTRA_CATEGORIES = 20;
const MAX_MODELS = 100;
const MAX_SIDE_CM = 200;
const MAX_WEIGHT_GRAM = 50_000;

const moment = z.iso.datetime().transform((text) => new Date(text));
const side = z.int().min(1).max(MAX_SIDE_CM);
/** As it is printed on the label. */
const skuSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]+(-[A-Z0-9]+)*$/, 'Use letters without marks, digits and "-".')
  .max(64);

const sheetFields = {
  name: lineSchema(),
  status: z.enum(PART_STATUSES).default('draft'),
  categoryId: bodyIdSchema,
  extraCategoryIds: z.array(bodyIdSchema).max(MAX_EXTRA_CATEGORIES).default([]),
  compatibility: z
    .array(
      z.strictObject({ modelId: bodyIdSchema, status: z.enum(COMPATIBILITY_STATUSES), note: optionalText(MAX_TEXT) }),
    )
    .max(MAX_MODELS)
    .default([]),
  compatibilityNote: optionalText(MAX_TEXT),
  conditionId: bodyIdSchema,
  defect: z
    .strictObject({ place: lineSchema(), severity: z.enum(DEFECT_SEVERITIES), effect: lineSchema(MAX_TEXT) })
    .nullable()
    .default(null),
  source: z.enum(STOCK_SOURCES),
  sourceNote: optionalText(MAX_TEXT),
  warehouseLocation: optionalText(MAX_NAME),
  dimensions: optionalText(),
  joint: optionalText(),
  /** The parcel it needs alone; the shop's usual box when left out. */
  packaging: z
    .strictObject({
      lengthCm: side,
      widthCm: side,
      heightCm: side,
      weightGram: z.int().min(1).max(MAX_WEIGHT_GRAM),
      fragile: z.boolean().default(true),
      orientation: z.enum(['any', 'flat']).default('any'),
    })
    .nullable()
    .default(null),
  description: optionalText(MAX_TEXT),
  /** Empty for a draft without a photo. */
  imageUrl: z.union([z.literal(''), pictureUrlSchema]).default(''),
  images: z.array(pictureUrlSchema).max(MAX_IMAGES).default([]),
  /** 0 for a draft without a price. */
  listPriceVnd: priceSchema.default(0),
  sale: z.strictObject({ priceVnd: vndSchema, startsAt: moment, endsAt: moment }).nullable().default(null),
};

export const addPartSchema = z.strictObject({
  ...sheetFields,
  /** Left out: the next number of its top category. */
  sku: skuSchema.optional(),
  /** What is on the shelf already; it comes in as a receipt. */
  stock: z
    .strictObject({ quantity: z.int().min(1).max(MAX_STOCK), unitCostVnd: priceSchema.nullable().default(null) })
    .nullable()
    .default(null),
});
export type AddPartDto = z.output<typeof addPartSchema>;

/** The whole sheet as it should be. */
export const editPartSchema = z.strictObject({
  ...sheetFields,
  sku: skuSchema,
  /** The one that was read: when somebody saved since, nothing is written. */
  version: z.int().min(1),
});
export type EditPartDto = z.output<typeof editPartSchema>;

const nullableText = z.string().nullable();
const time = z.iso.datetime();
export const partResponseSchema = z.object({
  id: z.int(),
  slug: z.string(),
  version: z.int(),
  sku: z.string(),
  /** An order or a receipt has it, so the SKU stays. */
  isSkuFixed: z.boolean(),
  name: z.string(),
  status: z.enum(PART_STATUSES),
  /** Sold out is a part on sale without units left. */
  shownStatus: z.enum(SHOWN_STATUSES),
  categoryId: z.int(),
  extraCategoryIds: z.array(z.int()),
  compatibility: z.array(
    z.object({
      modelId: z.int(),
      code: z.string(),
      name: z.string(),
      status: z.enum(COMPATIBILITY_STATUSES),
      note: nullableText,
    }),
  ),
  compatibilityNote: nullableText,
  conditionId: z.int(),
  defect: z.object({ place: z.string(), severity: z.enum(DEFECT_SEVERITIES), effect: z.string() }).nullable(),
  source: z.enum(STOCK_SOURCES),
  /** Can name whoever sold it to the shop. */
  sourceNote: personal(nullableText),
  warehouseLocation: nullableText,
  dimensions: nullableText,
  joint: nullableText,
  packaging: z
    .object({
      lengthCm: z.number(),
      widthCm: z.number(),
      heightCm: z.number(),
      weightGram: z.number(),
      fragile: z.boolean(),
      orientation: z.enum(['any', 'flat']),
    })
    .nullable(),
  description: nullableText,
  imageUrl: z.string(),
  images: z.array(z.string()),
  listPriceVnd: z.int(),
  sale: z.object({ priceVnd: z.int(), startsAt: time, endsAt: time }).nullable(),
  /** What a customer pays now. */
  salePriceVnd: z.int(),
  stock: z.object({
    /** Customers can buy these. */
    available: z.int(),
    /** Ordered, or in a checkout, and still in the shop. */
    held: z.int(),
    physical: z.int(),
  }),
  sold: z.int(),
  /** Of the latest receipt; `null` when nobody knows it or this person may not see it. */
  costVnd: z.int().nullable(),
  /** For admins; `null` without a cost. */
  profit: z.object({ grossProfitVnd: z.int(), marginBps: z.int().nullable() }).nullable(),
  createdByName: nullableText,
  createdAt: time,
  updatedAt: time,
});
export type PartDto = z.output<typeof partResponseSchema>;

export const partPicturesResponseSchema = z.array(z.string());
