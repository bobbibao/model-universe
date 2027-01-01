import type { IAdminProductCard, IStaffProduct } from '../../../catalog/products/index.js';
import type { ShopProductAnswer, ShopProductPageAnswer } from './product.schema.js';

/** Older pictures are files of the site itself. */
const absoluteUrl = (address: string, shopUrl: string): string =>
  address.startsWith('/') ? `${shopUrl}${address}` : address;

/** The addresses of the shop and of the admin site. */
export interface ISites {
  readonly shopUrl: string;
  readonly adminUrl: string;
}

/** Field by field: the products of staff also hold the cost and the supplier, which stay in the shop. */
const factsOf = (product: IAdminProductCard | IStaffProduct, { shopUrl, adminUrl }: ISites) => ({
  id: product.id,
  sku: product.sku,
  name: product.name,
  adminUrl: `${adminUrl}/admin/products/${product.id}`,
  shopUrl: `${shopUrl}/san-pham/${product.slug}`,
  imageUrl: absoluteUrl(product.imageUrl, shopUrl),
  brandName: product.brandName,
  modelCode: product.modelCode,
  scale: product.scale,
  condition: product.itemType,
  conditionLabels: [...product.conditionLabels],
  conditionPercent: product.conditionPercent,
  isArchived: product.isArchived,
  listingStatus: product.listingStatus,
  inventoryStatus: product.inventoryStatus,
  isFeatured: product.isFeatured,
  isOfPartner: product.partnerId !== null,
  sellingPriceVnd: product.sellingPriceVnd,
  listPriceVnd: product.listPriceVnd,
  salePriceVnd: product.salePriceVnd,
  discountPercent: product.discountPercent,
  stock: product.stock,
  sold: product.sold,
  updatedAt: product.updatedAt.toISOString(),
});

export const shopProductOf = (product: IAdminProductCard, sites: ISites): ShopProductAnswer => ({
  ...factsOf(product, sites),
  category: product.category?.name ?? null,
});

export const shopProductPageOf = (product: IStaffProduct, sites: ISites): ShopProductPageAnswer => ({
  ...factsOf(product, sites),
  categoryId: product.categoryId,
  contentVersion: product.contentVersion,
  assemblyState: product.assemblyState,
  conditionNodeIds: [...product.conditionNodeIds],
  isConditionLocked: product.isIdentityLocked,
  conditionNote: product.conditionNote,
  boxCondition: product.boxCondition,
  includedAccessories: [...product.includedAccessories],
  missingAccessories: [...product.missingAccessories],
  defects: [...product.defects],
  images: product.images.map((image) => absoluteUrl(image, sites.shopUrl)),
  description: product.description,
  descriptionVi: product.descriptionVi,
  descriptionEn: product.descriptionEn,
  weight: product.weight,
  dimensions: product.dimensions,
  buybackPriceVnd: product.buybackPriceVnd,
  receivedAt: product.receivedAt.toISOString(),
  otherConditions: product.products
    .filter(({ id }) => id !== product.id)
    .map((other) => ({
      id: other.id,
      sku: other.sku,
      name: other.name,
      condition: other.itemType,
      conditionLabels: [...other.conditionLabels],
      sellingPriceVnd: other.sellingPriceVnd,
      listPriceVnd: other.listPriceVnd,
      stock: other.stock,
      isArchived: other.isArchived,
    })),
});
