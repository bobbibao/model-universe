/** What one unit costs the shop, approved by a second admin. */
export interface ICostProfile {
  readonly buyInVnd: number;
  readonly repairVnd: number;
  readonly packagingVnd: number;
  readonly handlingVnd: number;
  readonly shippingSubsidyVnd: number;
  readonly fixedFeeVnd: number;
  readonly expectedReturnVnd: number;
}

/** The latest receipt counts when it is higher than the buy-in of the profile, or when there is no profile. */
export const unitCostVnd = (importPriceVnd: number, profile: ICostProfile | undefined): number => {
  if (!profile) return importPriceVnd;
  const { buyInVnd, ...extras } = profile;
  return (
    Object.values(extras).reduce((sum: number, amountVnd: number) => sum + amountVnd, 0) +
    Math.max(buyInVnd, importPriceVnd)
  );
};
