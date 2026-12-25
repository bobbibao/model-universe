import type { IProductCard, IProductUnitView } from '../../../catalog/products/index.js';
import type { ProductAnswer } from './shop-tools.schema.js';

/** Older pictures are files of the site itself. */
const absoluteUrl = (address: string, shopUrl: string): string =>
  address.startsWith('/') ? `${shopUrl}${address}` : address;

/** Only what the page of the product shows: no seller, internal id or number sold. */
export const productAnswerOf = (product: IProductCard, shopUrl: string): ProductAnswer => ({
  id: product.id,
  slug: product.slug,
  name: product.name,
  url: `${shopUrl}/san-pham/${product.slug}`,
  imageUrl: absoluteUrl(product.imageUrl, shopUrl),
  brandName: product.brandName,
  modelCode: product.modelCode,
  scale: product.scale,
  category: product.category?.name ?? null,
  condition: product.itemType,
  conditionLabels: [...product.conditionLabels],
  conditionPercent: product.conditionPercent,
  assemblyState: product.assemblyState,
  priceVnd: product.salePriceVnd,
  listPriceVnd: product.listPriceVnd,
  discountPercent: product.discountPercent,
  discountEndsAt: product.discountEndsAt,
  stock: product.stock,
  rating: product.rating,
  reviewCount: product.reviewCount,
});

/** The same with what the shop says about this very unit. */
export const unitAnswerOf = (unit: IProductUnitView, shopUrl: string) => ({
  ...productAnswerOf(unit, shopUrl),
  conditionNote: unit.conditionNote,
  boxCondition: unit.boxCondition,
  includedAccessories: unit.includedAccessories,
  missingAccessories: unit.missingAccessories,
  defects: unit.defects,
  images: unit.images.map((image) => absoluteUrl(image, shopUrl)),
});
