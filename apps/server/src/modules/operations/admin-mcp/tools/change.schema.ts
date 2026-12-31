import { z } from 'zod';
import { idSchema, POSTGRES_INTEGER_MAX, vndSchema } from '#platform/http/request.schema.js';
import { ADJUSTMENT_REASONS, MAX_STOCK } from '../../../catalog/inventory/index.js';
import { productContentFields } from '../../../catalog/products/index.js';
import { PROPOSAL_STATES } from '../domain/proposal.entity.js';

const MAX_PICTURES = 10;

export const idempotencyKey = z
  .string()
  .regex(/^[\w-]{8,100}$/)
  .describe(
    'Your own name for this one change, such as a new UUID. Send the same key only to repeat the very same call, for ' +
      'example after a timeout: it is not done twice.',
  );
export const productId = idSchema.describe('The id, from list_shop_products.');
export const contentVersion = z
  .string()
  .max(64)
  .describe('Of the product as you read it with get_shop_product. Refused when somebody changed it since.');

/** An application that has only the name of a file, or a path of its own machine, is told what to do instead. */
const NO_PICTURE_LINK =
  'INVALID_FILE_REFERENCE: this is no public https address. Send a picture the person attached with ' +
  'upload_product_images, and use the url it answers here.';
export const pictureLink = z.url({ protocol: /^https$/, error: NO_PICTURE_LINK }).max(2000);
const pictures = z
  .array(pictureLink)
  .min(1)
  .max(MAX_PICTURES)
  .describe(
    `1 to ${MAX_PICTURES} public https addresses of JPG, PNG or WebP files up to 5 MB, the main picture first. The shop ` +
      'keeps a copy. For pictures the person attached, the url upload_product_images answered; never a path such as ' +
      '/mnt/data. A second-hand product needs photos of that very unit.',
  );
const why = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .describe('For the admin who decides, in Vietnamese: where the number comes from.');

const { name, brandName, itemType: condition, conditionNodeIds, ...content } = productContentFields;
const described = {
  name,
  brandName,
  condition: condition.describe('new, or preowned for a second-hand one.'),
  conditionNodeIds: conditionNodeIds.describe('From list_catalog_choices.'),
  ...content,
  categoryId: content.categoryId.describe('From list_catalog_choices.'),
  descriptionVi: content.descriptionVi.describe('What customers read in Vietnamese.'),
  descriptionEn: content.descriptionEn.describe('What customers read in English.'),
};

export const addProductToolSchema = z.object({
  idempotencyKey,
  sku: z.string().trim().min(1).max(255).describe('The code of the shop for it; no other product has it.'),
  name,
  brandName,
  sellingPriceVnd: vndSchema.describe('In VND. The list price and the buyback price follow from it.'),
  pictures,
  condition: described.condition.default('new'),
  conditionNodeIds: described.conditionNodeIds.default([]),
  modelCode: content.modelCode.default(null),
  scale: content.scale.default(null),
  categoryId: described.categoryId.default(null),
  description: content.description.default(null),
  descriptionVi: described.descriptionVi.default(null),
  descriptionEn: described.descriptionEn.default(null),
  assemblyState: content.assemblyState.default('unassembled'),
  boxCondition: content.boxCondition.default(null),
  conditionNote: content.conditionNote.default(null),
  conditionPercent: content.conditionPercent.default(null),
  includedAccessories: content.includedAccessories.default([]),
  missingAccessories: content.missingAccessories.default([]),
  defects: content.defects.default([]),
});
export type AddProductToolDto = z.output<typeof addProductToolSchema>;

export const editProductToolSchema = z.object({
  idempotencyKey,
  productId,
  contentVersion,
  changes: z
    .object({ ...described, pictures: pictures.describe('All pictures from now on, the main one first.') })
    .partial()
    .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
      error: 'Name what to change.',
    })
    .describe('Only what changes. An empty text or null takes a text away; a list replaces the whole list.'),
});
export type EditProductToolDto = z.output<typeof editProductToolSchema>;

export const proposePriceToolSchema = z.object({
  idempotencyKey,
  productId,
  sellingPriceVnd: vndSchema.describe('The new one. The list price and the buyback price follow from it.'),
  expectedSellingPriceVnd: vndSchema.nullable().describe('The sellingPriceVnd you read with get_shop_product.'),
  why,
});
export type ProposePriceToolDto = z.output<typeof proposePriceToolSchema>;

export const proposeStockToolSchema = z.object({
  idempotencyKey,
  productId,
  stock: z.int().min(0).max(MAX_STOCK).describe('How many there are, as somebody counted; not the difference.'),
  expectedStock: z.int().min(0).max(POSTGRES_INTEGER_MAX).describe('The stock you read with get_shop_product.'),
  reason: z.enum(ADJUSTMENT_REASONS),
  why,
});
export type ProposeStockToolDto = z.output<typeof proposeStockToolSchema>;

export const undoChangeToolSchema = z.object({
  idempotencyKey,
  changeId: idSchema.describe('From the answer of the tool that made the change.'),
});
export type UndoChangeToolDto = z.output<typeof undoChangeToolSchema>;

const facts = z.record(z.string(), z.unknown());
export const changeAnswerSchema = z.object({
  changeId: z.int().describe('Keep it: undo_change needs it.'),
  productId: z.int(),
  adminUrl: z.url().describe('Its page on the admin site.'),
  before: facts.describe('Only what changed.'),
  after: facts,
  contentVersion: z.string().nullable().describe('Of the product now, for the next edit.'),
  isRepeated: z.boolean().describe('true: this key came before, and nothing was done again.'),
  whatNow: z.string().describe('Tell the person this.'),
});
export type ChangeAnswer = z.input<typeof changeAnswerSchema>;

export const listProposalsToolSchema = z.object({
  state: z.enum(PROPOSAL_STATES).optional().describe('Left out: all.'),
  page: z.int().min(1).max(1000).default(1),
});
export type ListProposalsToolDto = z.output<typeof listProposalsToolSchema>;

export const proposalsAnswerSchema = z.object({
  page: z.int(),
  perPage: z.int(),
  total: z.int().describe('Proposals on all pages.'),
  approvalUrl: z.url().describe('Where an admin approves them.'),
  proposals: z.array(
    z.object({
      id: z.int(),
      changeId: z.int().describe('For undo_change, while it is open.'),
      productId: z.int(),
      productName: z.string(),
      sku: z.string(),
      kind: z.enum(['price', 'stock']),
      before: facts,
      after: facts,
      why: z.string(),
      state: z.enum(PROPOSAL_STATES),
      isOutdated: z.boolean().describe('true: the price or the stock changed since, so nobody can approve it.'),
      application: z.string(),
      createdAt: z.iso.datetime(),
    }),
  ),
});
