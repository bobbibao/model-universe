import { z } from 'zod';
import { pageQueryFields } from '#platform/http/request.schema.js';
import {
  lineSchema,
  MAX_NAME,
  MAX_TEXT,
  optionalPictureSchema,
  optionalText,
  pageFields,
  searchSchema,
} from './fields.js';

export const MAX_CODE = 64;
export const MAX_SCALE = 32;
const MAX_ALIASES = 30;

export const listPartModelsSchema = z.object({
  ...pageQueryFields,
  /** Any of its names, its code, brand or series, with or without marks. */
  q: searchSchema.optional(),
  isActive: z.stringbool().optional(),
});
export type ListPartModelsDto = z.output<typeof listPartModelsSchema>;

export const savePartModelSchema = z.strictObject({
  code: lineSchema(MAX_CODE),
  name: lineSchema(),
  nameEn: optionalText(),
  nameZh: optionalText(),
  /** What else people call it: customers find its parts by these names too. */
  aliases: z.array(lineSchema()).max(MAX_ALIASES).default([]),
  brandName: lineSchema(MAX_NAME),
  series: optionalText(MAX_NAME),
  modelVersion: optionalText(MAX_NAME),
  scale: optionalText(MAX_SCALE),
  imageUrl: optionalPictureSchema,
  note: optionalText(MAX_TEXT),
  isActive: z.boolean().default(true),
});
export type SavePartModelDto = z.output<typeof savePartModelSchema>;

export const partModelResponseSchema = z.object({
  id: z.int(),
  code: z.string(),
  name: z.string(),
  nameEn: z.string().nullable(),
  nameZh: z.string().nullable(),
  aliases: z.array(z.string()),
  brandName: z.string(),
  series: z.string().nullable(),
  modelVersion: z.string().nullable(),
  scale: z.string().nullable(),
  imageUrl: z.string().nullable(),
  note: z.string().nullable(),
  isActive: z.boolean(),
});
export type PartModelDto = z.output<typeof partModelResponseSchema>;

export const partModelPageResponseSchema = z.object({
  ...pageFields,
  items: z.array(partModelResponseSchema.extend({ partCount: z.int() })),
});
export type PartModelPageDto = z.output<typeof partModelPageResponseSchema>;

export const listShopModelsSchema = z.object({
  /** Any of its names, its code or brand, with or without marks. */
  q: searchSchema.optional(),
  /** Without `q`: the models that the name of a part speaks of. */
  partName: searchSchema.optional(),
});
export type ListShopModelsDto = z.output<typeof listShopModelsSchema>;

export const shopModelsResponseSchema = z.array(
  z.object({
    /** Of the compatible model that it is already; `null` until somebody adds it. */
    modelId: z.int().nullable(),
    code: z.string(),
    name: z.string(),
    brandName: z.string(),
    scale: z.string().nullable(),
    imageUrl: z.string().nullable(),
  }),
);
export type ShopModelsDto = z.output<typeof shopModelsResponseSchema>;
