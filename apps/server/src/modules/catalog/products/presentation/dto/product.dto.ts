import { z } from 'zod';
import { POSTGRES_INTEGER_MAX, vndSchema } from '#platform/http/request.schema.js';
import {
  ASSEMBLY_STATES,
  INVENTORY_STATUSES,
  type IProductSheet,
  MODEL_KINDS,
} from '../../domain/products/product-sheet.js';

/** The whole catalog on one screen. */
const MAX_BULK = 500;
const MAX_CONDITIONS = 100;
const MAX_IMAGES = 10;
const MAX_ITEMS = 30;
const MAX_LINE = 255;
const MAX_TEXT = 20_000;

const id = z.int().min(1).max(POSTGRES_INTEGER_MAX);
const line = z.string().trim().min(1).max(MAX_LINE);
/** An empty text is none. */
const optionalText = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .nullable()
    .transform((text) => (text === '' ? null : text));
const items = z.array(line).max(MAX_ITEMS);
/** Uploaded to the shop, part of the first catalog, or on the web. */
const pictureUrl = line.refine((url) => /^(\/uploads\/|\/images\/catalog\/|https?:\/\/[^\s/])/.test(url), {
  error: 'Choose an uploaded picture or a web address.',
});
const moment = z.iso.datetime().transform((text) => new Date(text));
const side = z.int().min(1).max(200);
const itemType = z.enum(['new', 'preowned']);
const conditionNodeIds = z.array(id).max(MAX_CONDITIONS);
const importPriceVnd = z.int().min(0).max(POSTGRES_INTEGER_MAX);

const packaging = z
  .strictObject({
    lengthCm: side,
    widthCm: side,
    heightCm: side,
    weightGram: z.int().min(1).max(50_000),
    fragile: z.boolean().default(true),
    orientation: z.enum(['any', 'flat']).default('flat'),
  })
  .nullable();

const unitFields = {
  assemblyState: z.enum(ASSEMBLY_STATES),
  boxCondition: optionalText(MAX_LINE),
  conditionNote: optionalText(MAX_TEXT),
  conditionPercent: z.int().min(1).max(100).nullable(),
  includedAccessories: items,
  missingAccessories: items,
  defects: items,
  images: z.array(pictureUrl).max(MAX_IMAGES),
  receivedAt: moment,
  inventoryStatus: z.enum(INVENTORY_STATUSES),
  isServiceReference: z.boolean(),
};

const sheetFields = {
  ...unitFields,
  name: line,
  brandName: line,
  sku: line,
  modelCode: optionalText(MAX_LINE),
  modelKind: z.enum(MODEL_KINDS).nullable(),
  scale: optionalText(MAX_LINE),
  description: optionalText(MAX_TEXT),
  descriptionEn: optionalText(MAX_TEXT),
  descriptionVi: optionalText(MAX_TEXT),
  categoryId: id.nullable(),
  supplierId: id.nullable(),
  weight: optionalText(MAX_LINE),
  dimensions: optionalText(MAX_LINE),
  packaging,
  imageUrl: pictureUrl,
  isFeatured: z.boolean(),
};

/** What a product says, for the forms of other modules: no price, no stock and nothing about its sale. */
export const productContentFields = {
  name: line,
  brandName: line,
  modelCode: sheetFields.modelCode,
  scale: sheetFields.scale,
  categoryId: sheetFields.categoryId,
  description: sheetFields.description,
  descriptionVi: sheetFields.descriptionVi,
  descriptionEn: sheetFields.descriptionEn,
  itemType,
  conditionNodeIds,
  assemblyState: unitFields.assemblyState,
  boxCondition: unitFields.boxCondition,
  conditionNote: unitFields.conditionNote,
  conditionPercent: unitFields.conditionPercent,
  includedAccessories: items,
  missingAccessories: items,
  defects: items,
};

const newUnitFields = {
  assemblyState: unitFields.assemblyState.default('unassembled'),
  boxCondition: unitFields.boxCondition.default(null),
  conditionNote: unitFields.conditionNote.default(null),
  conditionPercent: unitFields.conditionPercent.default(null),
  includedAccessories: items.default([]),
  missingAccessories: items.default([]),
  defects: items.default([]),
  images: unitFields.images.default([]),
  /** Today, when left out. */
  receivedAt: moment.optional(),
  inventoryStatus: unitFields.inventoryStatus.default('available'),
  isServiceReference: unitFields.isServiceReference.default(true),
};

/** Unknown fields are refused: nobody types a list price, a buyback price or a stock. */
export const addProductSchema = z.strictObject({
  ...sheetFields,
  ...newUnitFields,
  modelCode: sheetFields.modelCode.default(null),
  modelKind: sheetFields.modelKind.default(null),
  scale: sheetFields.scale.default(null),
  description: sheetFields.description.default(null),
  descriptionEn: sheetFields.descriptionEn.default(null),
  descriptionVi: sheetFields.descriptionVi.default(null),
  categoryId: sheetFields.categoryId.default(null),
  supplierId: sheetFields.supplierId.default(null),
  weight: sheetFields.weight.default(null),
  dimensions: sheetFields.dimensions.default(null),
  packaging: sheetFields.packaging.default(null),
  isFeatured: sheetFields.isFeatured.default(false),
  modelFamilyId: id.optional(),
  itemType: itemType.default('new'),
  conditionNodeIds: conditionNodeIds.default([]),
  sellingPriceVnd: vndSchema,
  importPriceVnd: importPriceVnd.default(0),
  isArchived: z.boolean().default(true),
});
export type AddProductDto = z.output<typeof addProductSchema>;

export const addProductConditionSchema = z.strictObject({
  ...newUnitFields,
  itemType,
  conditionNodeIds: conditionNodeIds.default([]),
  sellingPriceVnd: vndSchema,
  importPriceVnd: importPriceVnd.default(0),
  sku: line.optional(),
  imageUrl: pictureUrl.optional(),
});
export type AddProductConditionDto = z.output<typeof addProductConditionSchema>;

/** What is left out stays as it is. */
export const editProductSchema = z.strictObject({
  ...z.object(sheetFields).partial().shape,
  itemType: itemType.optional(),
  conditionNodeIds: conditionNodeIds.optional(),
  sellingPriceVnd: vndSchema.optional(),
  expectedListPriceVnd: vndSchema.optional(),
  isArchived: z.boolean().optional(),
});
export type EditProductDto = z.output<typeof editProductSchema>;

export const editProductsInBulkSchema = z.strictObject({
  items: z
    .array(z.strictObject({ productId: id, expectedUpdatedAt: moment }))
    .min(1)
    .max(MAX_BULK)
    .refine((chosen) => new Set(chosen.map(({ productId }) => productId)).size === chosen.length, {
      error: 'Name each product once.',
    }),
  changes: z
    .strictObject({
      itemType: itemType.optional(),
      conditionNodeIds: conditionNodeIds.optional(),
      isFeatured: z.boolean().optional(),
      isArchived: z.boolean().optional(),
      inventoryStatus: z.enum(INVENTORY_STATUSES).optional(),
      isServiceReference: z.boolean().optional(),
    })
    .refine((changes) => Object.keys(changes).length > 0, { error: 'Choose what to change.' })
    .refine(({ isArchived, isFeatured }) => !(isArchived && isFeatured), {
      path: ['isFeatured'],
      error: 'A product off sale is never featured.',
    }),
});
export type EditProductsInBulkDto = z.output<typeof editProductsInBulkSchema>;

export const verifyOwnershipSchema = z.strictObject({
  ownershipVerified: z.literal(true),
  reference: z.string().trim().min(8).max(1000),
});
export type VerifyOwnershipDto = z.output<typeof verifyOwnershipSchema>;

/** Only the fields a request named: an absent one must not hide the current value. */
export const sheetOf = (dto: object): Partial<IProductSheet> =>
  Object.fromEntries(Object.entries(dto).filter(([field, value]) => field in sheetFields && value !== undefined));

const time = z.iso.datetime();
const nullableText = z.string().nullable();
const siblingFields = {
  id: z.int(),
  sku: z.string(),
  name: z.string(),
  itemType,
  conditionNodeIds: z.array(z.int()),
  conditionLabels: z.array(z.string()),
  sellingPriceVnd: z.int().nullable(),
  listPriceVnd: z.int(),
  buybackPriceVnd: z.int().nullable(),
  importPriceVnd: z.int(),
  stock: z.int(),
  imageUrl: z.string(),
  isArchived: z.boolean(),
  inventoryStatus: z.enum(INVENTORY_STATUSES),
};
export const productResponseSchema = z.object({
  ...siblingFields,
  partnerId: z.int().nullable(),
  slug: z.string(),
  brandName: z.string(),
  modelCode: nullableText,
  modelKind: z.enum(MODEL_KINDS).nullable(),
  scale: nullableText,
  description: nullableText,
  descriptionEn: nullableText,
  descriptionVi: nullableText,
  categoryId: z.int().nullable(),
  supplierId: z.int().nullable(),
  weight: nullableText,
  dimensions: nullableText,
  packaging: z
    .object({
      lengthCm: z.int(),
      widthCm: z.int(),
      heightCm: z.int(),
      weightGram: z.int(),
      fragile: z.boolean(),
      orientation: z.enum(['any', 'flat']),
    })
    .nullable(),
  assemblyState: z.enum(ASSEMBLY_STATES),
  boxCondition: nullableText,
  conditionNote: nullableText,
  conditionPercent: z.int().nullable(),
  includedAccessories: z.array(z.string()),
  missingAccessories: z.array(z.string()),
  defects: z.array(z.string()),
  images: z.array(z.string()),
  receivedAt: time,
  isServiceReference: z.boolean(),
  isFeatured: z.boolean(),
  modelFamilyId: z.int().nullable(),
  combinationKey: nullableText,
  needsReview: z.boolean(),
  sellingPriceApprovedAt: time.nullable(),
  sellingPriceApprovedByUserId: z.int().nullable(),
  sold: z.int(),
  listingStatus: z.string(),
  requiresIntake: z.boolean(),
  isMerged: z.boolean(),
  salesChannel: z.string(),
  ownershipVerifiedAt: time.nullable(),
  ownershipReference: nullableText,
  updatedAt: time,
  isIdentityLocked: z.boolean(),
  source: z
    .object({
      catalogKey: z.string(),
      manufacturerSku: nullableText,
      variantName: nullableText,
      productType: nullableText,
      imageStatus: z.string(),
      imageSourceUrl: nullableText,
      imageSearchUrl: nullableText,
      retailerSku: nullableText,
      verification: nullableText,
      sourceUrl: nullableText,
      priceSource: nullableText,
      notes: nullableText,
    })
    .nullable(),
  products: z.array(z.object(siblingFields)),
});
export const bulkResultResponseSchema = z.object({ selectedCount: z.int(), updatedCount: z.int() });
export const pictureUrlsResponseSchema = z.array(z.string());
