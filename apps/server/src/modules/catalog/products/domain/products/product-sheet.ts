import type { ItemType } from './item-type.policy.js';
import type { IPackaging } from '../sale-items/sale-item.js';

export const ASSEMBLY_STATES = ['unassembled', 'partially_assembled', 'assembled', 'painted'] as const;
type AssemblyState = (typeof ASSEMBLY_STATES)[number];
/** `kit`: the customer puts it together. `metal_build`: it comes assembled. */
export const MODEL_KINDS = ['kit', 'metal_build'] as const;
export type ModelKind = (typeof MODEL_KINDS)[number];
export const INVENTORY_STATUSES = ['available', 'quarantine', 'donation_pending', 'recycle'] as const;
export type InventoryStatus = (typeof INVENTORY_STATUSES)[number];

/** The model itself: the same for each of its products, whatever condition they are in. */
export interface IModelIdentity {
  readonly name: string;
  readonly brandName: string;
  readonly modelCode: string | null;
  /** `null` for older products nobody has sorted yet. */
  readonly modelKind: ModelKind | null;
  readonly scale: string | null;
  readonly description: string | null;
  readonly descriptionEn: string | null;
  readonly descriptionVi: string | null;
  readonly categoryId: number | null;
  readonly supplierId: number | null;
  readonly weight: string | null;
  readonly dimensions: string | null;
  readonly packaging: IPackaging | null;
}

/** What is true of this product only. */
interface IUnitFacts {
  readonly assemblyState: AssemblyState;
  readonly boxCondition: string | null;
  readonly conditionNote: string | null;
  /** How good a used unit is, from 1 to 100; `null` for a new one. */
  readonly conditionPercent: number | null;
  readonly includedAccessories: readonly string[];
  readonly missingAccessories: readonly string[];
  readonly defects: readonly string[];
}

/** Where a product stands in the catalog: its model, new or used, and its conditions. */
export interface ICatalogPlace {
  readonly modelFamilyId: number;
  readonly itemType: ItemType;
  readonly conditionNodeIds: readonly number[];
  /** Two products with the same key are the same product. */
  readonly combinationKey: string;
}

/** What people write on a product. Its price, stock and place in the catalog have rules of their own. */
export interface IProductSheet extends IModelIdentity, IUnitFacts {
  readonly sku: string;
  readonly imageUrl: string;
  /** More pictures, in the order customers see them. */
  readonly images: readonly string[];
  readonly receivedAt: Date;
  readonly inventoryStatus: InventoryStatus;
  /** Whether buyback and pawn may be priced by it. */
  readonly isServiceReference: boolean;
  readonly isFeatured: boolean;
}

export const identityOf = (sheet: IModelIdentity): IModelIdentity => ({
  name: sheet.name,
  brandName: sheet.brandName,
  modelCode: sheet.modelCode,
  modelKind: sheet.modelKind,
  scale: sheet.scale,
  description: sheet.description,
  descriptionEn: sheet.descriptionEn,
  descriptionVi: sheet.descriptionVi,
  categoryId: sheet.categoryId,
  supplierId: sheet.supplierId,
  weight: sheet.weight,
  dimensions: sheet.dimensions,
  packaging: sheet.packaging,
});

/** The texts customers read follow the measured box, so staff enter the size once. */
export const boxTexts = ({ lengthCm, widthCm, heightCm, weightGram }: IPackaging) => ({
  weight: `${Number((weightGram / 1000).toFixed(2))} kg (cả hộp)`,
  dimensions: `${lengthCm} × ${widthCm} × ${heightCm} cm (hộp)`,
});
