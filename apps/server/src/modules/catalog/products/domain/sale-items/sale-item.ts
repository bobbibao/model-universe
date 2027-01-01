import type { ItemType } from '../products/item-type.policy.js';
import type { ModelKind } from '../products/product-sheet.js';

/** The retail box as shipped; `null` on a product means its grade's typical box is used. */
export interface IPackaging {
  readonly lengthCm: number;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly weightGram: number;
  readonly fragile: boolean;
  readonly orientation: 'any' | 'flat';
}

/** The state a unit is sold in. An order keeps it, so that later changes never rewrite what the customer bought. */
interface IUnitCondition {
  readonly condition: string;
  readonly itemType: ItemType;
  readonly modelFamilyId: number | null;
  readonly conditionNodeIds: readonly number[];
  readonly conditionLabels: readonly string[];
  readonly conditionNote: string | null;
  readonly assemblyState: string;
  readonly boxCondition: string | null;
  readonly includedAccessories: readonly string[];
  readonly missingAccessories: readonly string[];
  readonly defects: readonly string[];
}

/** A product as carts, orders, holds and returns need it. */
export interface ISaleItem extends IUnitCondition {
  readonly id: number;
  /** A model, or a loose part of `catalog/parts`. */
  readonly kind: 'model' | 'part';
  readonly sku: string;
  readonly slug: string;
  readonly name: string;
  readonly brandName: string;
  readonly imageUrl: string;
  readonly scale: string | null;
  readonly modelCode: string | null;
  readonly categoryId: number | null;
  /** `null` until an admin says so. */
  readonly modelKind: ModelKind | null;
  readonly descriptionEn: string | null;
  readonly descriptionVi: string | null;
  /** The seller; `null` for the shop's own goods. */
  readonly partnerId: number | null;
  /** Goes up with every change of a seller's listing. */
  readonly listingVersion: number;
  readonly dispatchDays: number;
  /** R, before a sale. What the customer pays comes from `PricingFacade`. */
  readonly listPriceVnd: number;
  /** S, once an admin approved one. */
  readonly sellingPriceVnd: number | null;
  /** The price of the latest receipt. The cost profit is computed from comes from `PricingFacade`. */
  readonly importPriceVnd: number;
  readonly stock: number;
  /** `web`, or `outlet` for goods that have to go. */
  readonly salesChannel: string;
  readonly rating: number;
  readonly reviewCount: number;
  /** Units customers have bought of it. */
  readonly sold: number;
  /** Published, not archived and not set aside. It says nothing about the stock. */
  readonly isSellable: boolean;
  /** Staff set the goods aside: nothing of them may leave the shop. */
  readonly isSetAside: boolean;
  /** When the shop's ownership of the goods was verified; holds need it. */
  readonly ownershipVerifiedAt: Date | null;
  readonly packaging: IPackaging | null;
}
