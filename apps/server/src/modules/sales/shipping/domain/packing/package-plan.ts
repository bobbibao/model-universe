import { splitVnd } from './split-vnd.js';
import type { IPricedPlan } from './price-plan.js';
import type { IPlacement } from './geometry.js';
import { PACKING_ALGORITHM_VERSION } from './candidate-plans.js';

export interface IParcelItem {
  readonly orderItemId: number;
  readonly productId: number;
  readonly name: string;
  readonly quantity: number;
}

/** One parcel of a stored plan (one carrier waybill), as checkout quoted it and staff pack it. */
export interface IParcel {
  readonly index: number;
  readonly cartonCode: string;
  readonly cartonName: string;
  readonly outerCm: readonly [number, number, number];
  readonly actualWeightGram: number;
  readonly volumetricWeightGram: number;
  readonly billableWeightGram: number;
  readonly feeVnd: number;
  /** The goods value inside, at the order's unit prices. */
  readonly goodsValueVnd: number;
  readonly items: readonly IParcelItem[];
  readonly placements: readonly IPlacement[];
}

/**
 * How an order ships: its parcels, the carrier, and what that costs. Stored on the checkout session and the order
 * (what the customer paid for) and as versions on `order_package_plan` (what staff pack).
 */
export interface IPackagePlan {
  readonly algorithmVersion: string;
  readonly carrierId: number | null;
  readonly carrierRuleVerified: boolean;
  readonly parcels: readonly IParcel[];
  readonly carrierFeeVnd: number;
  readonly cartonVnd: number;
  readonly handlingVnd: number;
  readonly totalVnd: number;
}

export const toPackagePlan = (priced: IPricedPlan, carrierRuleVerified: boolean): IPackagePlan => ({
  algorithmVersion: PACKING_ALGORITHM_VERSION,
  carrierId: priced.carrierId,
  carrierRuleVerified,
  parcels: priced.plan.parcels.map((parcel, index) => {
    const items = new Map<number, IParcelItem>();
    for (const unit of parcel.units) {
      const { orderItemId, productId, name } = unit;
      const quantity = (items.get(orderItemId)?.quantity ?? 0) + 1;
      items.set(orderItemId, { orderItemId, productId, name, quantity });
    }
    return {
      index: index + 1,
      cartonCode: parcel.carton.code,
      cartonName: parcel.carton.name,
      outerCm: [parcel.carton.outerLengthCm, parcel.carton.outerWidthCm, parcel.carton.outerHeightCm],
      actualWeightGram: parcel.actualWeightGram,
      volumetricWeightGram: parcel.volumetricWeightGram,
      billableWeightGram: parcel.billableWeightGram,
      feeVnd: priced.parcelFeesVnd[index] ?? 0,
      goodsValueVnd: parcel.declaredValueVnd,
      items: [...items.values()].sort((a, b) => a.orderItemId - b.orderItemId),
      placements: parcel.placements,
    };
  }),
  carrierFeeVnd: priced.totals.carrierFeeVnd,
  cartonVnd: priced.totals.cartonVnd,
  handlingVnd: priced.totals.handlingVnd,
  totalVnd: priced.totals.totalVnd,
});

/** The cash each parcel's courier collects: the order's COD split by the goods value of each parcel. */
export const parcelCodVnd = (plan: Pick<IPackagePlan, 'parcels'>, codVnd: number) =>
  splitVnd(
    codVnd,
    plan.parcels.map((parcel) => parcel.goodsValueVnd),
  );

/** A plan quoted before the order existed names order lines by position (1-based): give them the order item ids. */
export const withOrderItems = (plan: IPackagePlan, orderItemIds: readonly number[]): IPackagePlan => ({
  ...plan,
  parcels: plan.parcels.map((parcel) => ({
    ...parcel,
    items: parcel.items.map((item) => ({
      ...item,
      orderItemId: orderItemIds[item.orderItemId - 1] ?? item.orderItemId,
    })),
  })),
});
