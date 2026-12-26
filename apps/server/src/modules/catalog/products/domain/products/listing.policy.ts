interface IListingState {
  readonly listingStatus: string;
  readonly inventoryStatus: string;
  readonly isArchived: boolean;
  /** Set on a duplicate that was merged into another product. */
  readonly catalogCanonicalId: number | null;
}

/** Whether customers can see and buy it, stock aside. */
export const isSellable = (product: IListingState): boolean =>
  product.catalogCanonicalId === null &&
  !product.isArchived &&
  product.inventoryStatus === 'available' &&
  product.listingStatus === 'published';
