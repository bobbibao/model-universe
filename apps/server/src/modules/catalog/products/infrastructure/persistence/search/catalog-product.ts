import { literal, Op, type WhereOptions } from 'sequelize';
import { containsPattern } from '#database/folded-search.js';
import type { ICatalogProduct, IProductFilter } from '../../../application/search/ports/product.catalog.interface.js';
import { itemTypeOf } from '../../../domain/products/item-type.policy.js';
import { searchTermsOf } from '../../../domain/search/search-query.policy.js';
import type { ProductModel } from '../products/product.model.js';

const SEARCHED = ['name', 'brandName', 'sku', 'modelCode'] as const;

export const toCatalogProduct = (row: ProductModel): ICatalogProduct => ({
  id: row.id as number,
  uuid: row.uuid,
  slug: row.slug,
  sku: row.sku,
  name: row.name,
  brandName: row.brandName,
  modelCode: row.modelCode,
  scale: row.scale,
  description: row.description,
  descriptionEn: row.descriptionEn,
  descriptionVi: row.descriptionVi,
  weight: row.weight,
  dimensions: row.dimensions,
  categoryId: row.categoryId,
  partnerId: row.partnerId,
  modelFamilyId: row.modelFamilyId,
  itemType: itemTypeOf(row),
  conditionNodeIds: row.conditionNodeIds,
  conditionPercent: row.conditionPercent,
  conditionNote: row.conditionNote,
  assemblyState: row.assemblyState,
  boxCondition: row.boxCondition,
  includedAccessories: row.includedAccessories,
  missingAccessories: row.missingAccessories,
  defects: row.defects,
  imageUrl: row.imageUrl,
  listPriceVnd: row.priceVnd,
  isListPriceVerified: row.listPriceVerified,
  sellingPriceVnd: row.pricingReferenceMemberVnd,
  importPriceVnd: row.importPriceVnd,
  stock: row.stock,
  sold: row.sold,
  rating: row.rating,
  reviewCount: row.reviewCount,
  salesChannel: row.salesChannel,
  isFeatured: row.isFeatured,
  isArchived: row.isArchived,
  listingStatus: row.listingStatus,
  inventoryStatus: row.inventoryStatus,
  needsReview: row.catalogReviewRequired,
  ownershipVerifiedAt: row.ownershipVerifiedAt,
  receivedAt: row.productionDate ?? (row.createdAt as Date),
  createdAt: row.createdAt as Date,
  updatedAt: row.updatedAt as Date,
});

const matchesText = (text: string): WhereOptions => {
  const { modelCodes, names, words } = searchTermsOf(text);
  const isLike = (columns: readonly string[], part: string): WhereOptions[] =>
    columns.map((column) => ({ [column]: { [Op.iLike]: containsPattern(part) } }));
  const allWords: WhereOptions[] =
    words?.map((spellings) => ({ [Op.or]: spellings.flatMap((word) => isLike(SEARCHED, word)) })) ?? [];
  return {
    [Op.or]: [
      ...(modelCodes.length ? [{ modelCode: { [Op.in]: [...modelCodes] } }] : []),
      ...names.flatMap((name) => isLike(['name', 'modelCode'], name)),
      ...(words ? [allWords.length ? { [Op.and]: allWords } : literal('true')] : []),
    ],
  };
};

/** Older products have no model family; their condition says what they are, see `itemTypeOf`. */
const isOfType = (itemTypes: readonly string[]): WhereOptions => ({
  [Op.or]: [
    { modelFamilyId: { [Op.ne]: null }, itemTypeKey: { [Op.in]: [...itemTypes] } },
    ...(itemTypes.includes('new') ? [{ modelFamilyId: null, condition: 'new' }] : []),
    ...(itemTypes.includes('preowned') ? [{ modelFamilyId: null, condition: { [Op.ne]: 'new' } }] : []),
  ],
});

export const matchesFilter = (filter: IProductFilter): WhereOptions[] => {
  const conditions: WhereOptions[] = [];
  if (filter.text) conditions.push(matchesText(filter.text));
  for (const [column, values] of [
    ['brandName', filter.brandNames],
    ['scale', filter.scales],
    ['condition', filter.conditionTypes],
    ['assemblyState', filter.assemblyStates],
  ] as const)
    if (values?.length) conditions.push({ [column]: { [Op.in]: [...values] } });
  for (const [column, value] of [
    ['categoryId', filter.categoryId],
    ['partnerId', filter.partnerId],
    ['salesChannel', filter.salesChannel],
  ] as const)
    if (value !== undefined) conditions.push({ [column]: value });
  if (filter.itemTypes?.length) conditions.push(isOfType(filter.itemTypes));
  if (filter.conditionNodeIds?.length)
    conditions.push({
      [Op.or]: filter.conditionNodeIds.map((id) => ({ conditionNodeIds: { [Op.contains]: [id] } })),
    });
  if (filter.minListPriceVnd !== undefined) conditions.push({ priceVnd: { [Op.gte]: filter.minListPriceVnd } });
  if (filter.maxListPriceVnd !== undefined) conditions.push({ priceVnd: { [Op.lte]: filter.maxListPriceVnd } });
  if (filter.isInStock) conditions.push({ stock: { [Op.gt]: 0 } });
  if (filter.isFeatured) conditions.push({ isFeatured: true });
  return conditions;
};
