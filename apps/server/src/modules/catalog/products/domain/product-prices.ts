/** The prices of one of the shop's own products, as the admin manages them. */
export interface IProductPrices {
  readonly id: number;
  readonly sku: string;
  readonly name: string;
  readonly imageUrl: string;
  /** R, before a sale. */
  readonly listPriceVnd: number;
  /** S, which R follows. */
  readonly sellingPriceVnd: number | null;
  readonly buybackPriceVnd: number | null;
  /** The price of the latest receipt. */
  readonly importPriceVnd: number;
  /** The shop offers to buy back only at an approved S. */
  readonly sellingPriceApprovedAt: Date | null;
  /** `false` while it is sold at S without a real R. */
  readonly isListPriceVerified: boolean;
}

/** What still needs a look, archived products left out. */
export interface IPriceCounts {
  readonly products: number;
  /** R is not the one that follows from S. */
  readonly mismatched: number;
  /** S waits for an approval, or there is none. */
  readonly sellingPriceUnapproved: number;
  readonly soldAtSellingPrice: number;
}
