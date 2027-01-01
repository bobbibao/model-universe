export interface IProductSalePrice {
  /** What the customer pays for one unit, before vouchers. */
  readonly salePriceVnd: number;
  /** 0 without a running discount. */
  readonly discountPercent: number;
  readonly discountEndsAt: Date | null;
  readonly saleEventId: number | null;
}

/** What `pricing` tells about products; it answers for every one of them, by id. */
export interface ISalePrices {
  salePrices(
    products: readonly {
      readonly id: number;
      readonly partnerId: number | null;
      readonly listPriceVnd: number;
      readonly importPriceVnd: number;
    }[],
  ): Promise<ReadonlyMap<number, IProductSalePrice>>;
}
