/** What an admin checks before a unit the shop bought goes on sale (specification of 2026-10-25, section 12). */
export const LISTING_CHECKS = [
  'QC01',
  'QC02',
  'QC03',
  'QC04',
  'QC05',
  'QC06',
  'QC07',
  'QC08',
  'QC09',
  'QC10',
  'QC11',
  'QC12',
  'QC13',
  'QC14',
  'QC15',
  'QC16',
] as const;
export type ListingCheck = (typeof LISTING_CHECKS)[number];
export type ListingChecks = Readonly<Record<ListingCheck, boolean>>;

/** What the server knows itself; the reviewer cannot tick these. */
export interface ISystemChecks {
  /** The unit arrived. */
  readonly QC01: boolean;
  /** The inspection was recorded. */
  readonly QC02: boolean;
  /** The customer accepted the final offer. */
  readonly QC06: boolean;
  /** The settlement was verified. */
  readonly QC07: boolean;
  /** The unit was not taken into stock before. */
  readonly QC08: boolean;
  /** S of the product is approved. */
  readonly QC10: boolean;
  /** Who reviewed and when; true for every stored review. */
  readonly QC16: boolean;
}

export interface INewListingReview {
  readonly buybackRequestId: number;
  readonly productId: number;
  readonly checks: ListingChecks;
  readonly result: 'passed' | 'failed';
  readonly notes: string;
  readonly reviewerUserId: number;
  readonly reviewedAt: Date;
  /** What was reviewed: photos, price and condition. A later change of any of them makes the review void. */
  readonly listingDigest: string;
}

export interface IListingReview extends INewListingReview {
  readonly id: number;
  readonly invalidatedAt: Date | null;
  readonly invalidatedReason: string | null;
}

export const failedChecks = (checks: ListingChecks): ListingCheck[] => LISTING_CHECKS.filter((check) => !checks[check]);

export const combineChecks = (ticked: readonly ListingCheck[], system: ISystemChecks): ListingChecks => {
  const isMet = (check: ListingCheck) =>
    check in system ? system[check as keyof ISystemChecks] : ticked.includes(check);
  return Object.fromEntries(LISTING_CHECKS.map((check) => [check, isMet(check)])) as ListingChecks;
};

/** The review still stands for exactly this product as it is now. */
export const isReviewValid = (review: IListingReview | null, productId: number, listingDigest: string): boolean =>
  review?.result === 'passed' &&
  review.invalidatedAt === null &&
  review.productId === productId &&
  review.listingDigest === listingDigest;
