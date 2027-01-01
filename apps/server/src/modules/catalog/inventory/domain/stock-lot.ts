import type { StockCostMethod } from '@mu/domain';

/** Units that came in together: when, and what one of them was bought for. */
export interface ILotUnits {
  readonly quantity: number;
  /** `null` when nobody knows it. */
  readonly unitCostVnd: number | null;
  readonly receivedAt: Date;
}

/** Units of one lot: those left in it, or those somebody took out of it. */
export interface IUnitsOfLot extends ILotUnits {
  readonly lotId: number;
}

/** What the units of one product cost that an order took. */
export interface ICostOfGoods {
  readonly orderId: number;
  readonly productId: number;
  readonly quantity: number;
  /** `null` when the cost of one of them is unknown. */
  readonly costVnd: number | null;
}

/** Stable sorting preserves FIFO on ties and places unknown costs last. */
export const lotsForSale = (lots: readonly IUnitsOfLot[], method: StockCostMethod): readonly IUnitsOfLot[] =>
  method === 'FIFO' ? lots : lots.toSorted((a, b) => (b.unitCostVnd ?? -1) - (a.unitCostVnd ?? -1));

/** The quantity from the first of them on, or less when they do not hold that many. */
export const firstUnits = (lots: readonly IUnitsOfLot[], quantity: number): IUnitsOfLot[] => {
  let missing = quantity;
  return lots.flatMap((lot) => {
    const taken = Math.min(lot.quantity, missing);
    missing -= taken;
    return taken > 0 ? [{ ...lot, quantity: taken }] : [];
  });
};

/** A price of 0 is one that nobody entered. */
export const knownCostVnd = (priceVnd: number): number | null => (priceVnd > 0 ? priceVnd : null);
