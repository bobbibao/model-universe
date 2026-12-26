import type { IPackagePlan } from '../packing/package-plan.js';
import { splitVnd } from '../packing/split-vnd.js';

interface IParcelShare {
  readonly codAmountVnd: number;
  readonly declaredValueVnd: number;
}

/**
 * What the courier of one parcel collects and what its goods are worth, both by the value of the goods inside. The last
 * parcel to get a waybill collects whatever the others do not, so the parts always add up to the order.
 */
export const parcelShare = (
  plan: Pick<IPackagePlan, 'parcels'> | null,
  parcelIndex: number,
  order: { readonly outstandingVnd: number; readonly goodsValueVnd: number },
  others: readonly { readonly codAmountVnd: number }[],
): IParcelShare => {
  const { outstandingVnd, goodsValueVnd } = order;
  if (!plan || plan.parcels.length < 2) return { codAmountVnd: outstandingVnd, declaredValueVnd: goodsValueVnd };
  const weights = plan.parcels.map((parcel) => parcel.goodsValueVnd);
  const shareOf = (totalVnd: number) => splitVnd(totalVnd, weights)[parcelIndex - 1] ?? 0;
  const leftVnd = Math.max(0, outstandingVnd - others.reduce((sum, { codAmountVnd }) => sum + codAmountVnd, 0));
  const isLast = others.length === plan.parcels.length - 1;
  return {
    codAmountVnd: isLast ? leftVnd : Math.min(leftVnd, shareOf(outstandingVnd)),
    declaredValueVnd: shareOf(goodsValueVnd),
  };
};
