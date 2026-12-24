import type { PackOrientationMode } from './geometry.js';
import { DEFAULT_STACK_RULES } from './verify-placements.js';

/**
 * One carrier's parcel limits. SuperAI quotes and books by weight only, so the shop computes the billable weight
 * itself with the carrier's volumetric divisor; the carrier re-weighs and re-measures at pickup.
 */
export interface ICarrierParcelRule {
  readonly maxWeightGram: number;
  readonly maxSideCm: number;
  /** Length + width + height of the outer carton. */
  readonly maxSumCm: number;
  readonly volumetricDivisor: number;
  /** False until staff confirm the numbers against the carrier contract (the admin page shows a warning). */
  readonly verified: boolean;
}

export interface IPackingSettings {
  /** Cushioning kept against every carton wall, and bubble wrap around every unit. */
  readonly paddingCm: number;
  readonly wrapCm: number;
  readonly minSupportRatio: number;
  readonly maxStackLoadGram: number;
  /**
   * The shop's own cost per parcel (tape, wrap, labour) and the price of splitting an order (customers prefer one
   * parcel): both make an extra parcel worth it only when it really saves money.
   */
  readonly handlingVndPerParcel: number;
  readonly splitPenaltyVnd: number;
  readonly maxParcelsPerOrder: number;
  readonly maxUnits: number;
}

/** The packed size of a typical boxed kit per grade, used when a product has no packing size of its own. */
export interface ITypicalBox {
  readonly lengthCm: number;
  readonly widthCm: number;
  readonly heightCm: number;
  readonly weightGram: number;
  readonly orientation: PackOrientationMode;
}

export interface IPackingConfig {
  readonly settings: IPackingSettings;
  /** By the carrier's id at SuperAI ('10' is SPX, '2' GHN), and `default` for every other carrier. */
  readonly carriers: { readonly default: ICarrierParcelRule } & Readonly<Record<string, ICarrierParcelRule>>;
  /** For a product with neither its own packing size nor a known grade (the plan is then marked as estimated). */
  readonly fallback: ITypicalBox;
}

/**
 * Conservative starting values. Carrier limits are not published by SuperAI: they are marked unverified until staff
 * enter the numbers of the shop's SPX / SuperAI contract.
 */
export const DEFAULT_PACKING_CONFIG: IPackingConfig = {
  settings: {
    paddingCm: 2,
    wrapCm: 1,
    minSupportRatio: DEFAULT_STACK_RULES.minSupportRatio,
    maxStackLoadGram: DEFAULT_STACK_RULES.maxStackLoadGram,
    handlingVndPerParcel: 3_000,
    splitPenaltyVnd: 5_000,
    maxParcelsPerOrder: 4,
    maxUnits: 30,
  },
  carriers: {
    default: { maxWeightGram: 20_000, maxSideCm: 100, maxSumCm: 150, volumetricDivisor: 5000, verified: false },
    '10': { maxWeightGram: 20_000, maxSideCm: 100, maxSumCm: 150, volumetricDivisor: 6000, verified: false },
  },
  fallback: { lengthCm: 35, widthCm: 25, heightCm: 10, weightGram: 600, orientation: 'flat' },
};

export const carrierRule = (config: IPackingConfig, carrierId: number | string | null): ICarrierParcelRule =>
  config.carriers[String(carrierId ?? '')] ?? config.carriers.default;

/** A product's retail box as shipped. */
export interface IPackaging extends ITypicalBox {
  readonly fragile: boolean;
}

/** How a product is packed: its own box, or the shop's typical one, which is only an estimate. */
export const packagingOf = (config: IPackingConfig, packaging: IPackaging | null): IPackaging =>
  packaging ?? { ...config.fallback, fragile: true };
