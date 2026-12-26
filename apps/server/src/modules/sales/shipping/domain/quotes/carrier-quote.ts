import type { IPackagePlan } from '../packing/package-plan.js';

/** What one carrier takes for a parcel: the delivery and the insurance of its declared value. */
export interface ICarrierQuote {
  readonly carrierId: number;
  readonly carrierName: string;
  readonly shipmentFeeVnd: number;
  readonly insuranceFeeVnd: number;
  readonly feeVnd: number;
  /** In the carrier's words, such as "Khoảng 2.1 - 2.6 ngày". */
  readonly estimatedPickup: string | null;
  readonly estimatedDelivery: string | null;
}

/** The delivery a customer pays for. The checkout and the order keep all of it. */
export interface IShippingQuote {
  readonly feeVnd: number;
  /** The cheapest carrier; `null` for an estimate made without SuperAI. */
  readonly carrier: ICarrierQuote | null;
  /** Of each carrier the cheapest, for the customer to compare. */
  readonly options: readonly ICarrierQuote[];
  /** What the carrier bills, for all parcels. */
  readonly weightGram: number;
  readonly source: 'superai' | 'estimate';
  readonly plan: IPackagePlan;
}

const ESTIMATE_BASE_VND = 22_000;
const ESTIMATE_STEP_VND = 5_000;
const ESTIMATE_STEP_GRAM = 500;

/** Without SuperAI, for development and tests: 22,000 VND up to 500 g, then 5,000 VND for each started 500 g. */
export const estimatedFeeVnd = (billableWeightGram: number): number =>
  ESTIMATE_BASE_VND +
  Math.max(0, Math.ceil((billableWeightGram - ESTIMATE_STEP_GRAM) / ESTIMATE_STEP_GRAM)) * ESTIMATE_STEP_VND;

/** The quote of a whole plan by one carrier: its parcels added up. */
export const sumQuotes = (first: ICarrierQuote, others: readonly ICarrierQuote[]): ICarrierQuote =>
  others.reduce(
    (sum, quote) => ({
      ...sum,
      shipmentFeeVnd: sum.shipmentFeeVnd + quote.shipmentFeeVnd,
      insuranceFeeVnd: sum.insuranceFeeVnd + quote.insuranceFeeVnd,
      feeVnd: sum.feeVnd + quote.feeVnd,
      estimatedDelivery: sum.estimatedDelivery ?? quote.estimatedDelivery,
    }),
    first,
  );
