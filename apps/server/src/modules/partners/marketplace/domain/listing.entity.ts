import { createHash } from 'node:crypto';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import type { IListingPhoto } from './listing-photo.js';

export const LISTING_STATUSES = ['draft', 'review', 'rejected', 'approved', 'published', 'hidden'] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];
export const LISTING_CONDITIONS = ['new', 'preowned'] as const;
type ListingCondition = (typeof LISTING_CONDITIONS)[number];
export const ASSEMBLY_STATES = ['unassembled', 'partially_assembled', 'assembled', 'painted'] as const;
type AssemblyState = (typeof ASSEMBLY_STATES)[number];

/** What the seller says about the goods. */
export interface IListingContent {
  readonly name: string;
  readonly brandName: string;
  readonly modelCode: string;
  readonly scale: string | null;
  readonly description: string;
  readonly descriptionEn: string | null;
  readonly descriptionVi: string | null;
  readonly condition: ListingCondition;
  readonly assemblyState: AssemblyState;
  readonly boxCondition: string;
  readonly includedAccessories: readonly string[];
  readonly defects: readonly string[];
  readonly priceVnd: number;
  readonly stock: number;
  readonly dispatchDays: number;
  readonly categoryId: number | null;
  readonly weight: string | null;
  readonly dimensions: string | null;
}

export interface IListingRequest {
  readonly partnerId: number;
  /** The same key is the same listing, for ever. */
  readonly requestKey: string;
  readonly content: IListingContent;
  readonly photoIds: readonly number[];
}

export interface IListingProps extends IListingContent {
  /** A listing is a product of the shop with a seller. */
  readonly id: number;
  readonly partnerId: number;
  readonly sku: string;
  readonly status: ListingStatus;
  readonly version: number;
  readonly imageUrl: string;
  readonly requestKey: string | null;
  readonly requestDigest: string | null;
}

/** The entry in the history of a listing that says customers could see it from then on. */
export const LISTING_PUBLISHED = 'published';

export type ModerationAction = 'approve' | 'reject' | 'publish' | 'hide';

const EDITABLE: readonly ListingStatus[] = ['draft', 'rejected', 'hidden', 'approved'];
const SUBMITTABLE: readonly ListingStatus[] = ['draft', 'rejected'];
const HIDEABLE: readonly ListingStatus[] = ['draft', 'review', 'rejected', 'approved', 'published'];
const MODERATION = {
  approve: { from: ['review'], to: 'approved' },
  reject: { from: ['review'], to: 'rejected' },
  publish: { from: ['approved'], to: 'published' },
  hide: { from: HIDEABLE, to: 'hidden' },
} as const satisfies Record<ModerationAction, { readonly from: readonly ListingStatus[]; readonly to: ListingStatus }>;

const digestOf = ({ content, photoIds }: IListingRequest): string =>
  createHash('sha256').update(JSON.stringify({ content, photoIds })).digest('hex');

const skuOf = ({ partnerId, requestKey }: IListingRequest): string =>
  `MU-P${partnerId}-${createHash('sha256').update(requestKey).digest('hex').slice(0, 16).toUpperCase()}`;

/** Goods a seller offers. An admin approves the content, and puts them on sale once their guarantee is held. */
export class Listing {
  private constructor(private current: IListingProps) {}

  static draft(id: number, request: IListingRequest, cover: IListingPhoto): Listing {
    const { partnerId, requestKey, content } = request;
    return new Listing({
      ...content,
      id,
      partnerId,
      sku: skuOf(request),
      status: 'draft',
      version: 1,
      imageUrl: cover.url,
      requestKey,
      requestDigest: digestOf(request),
    });
  }

  /** For repositories only. */
  static restore(props: IListingProps): Listing {
    return new Listing(props);
  }

  get props(): IListingProps {
    return this.current;
  }

  assertSameRequest(request: IListingRequest): void {
    if (this.current.requestDigest !== digestOf(request))
      throw new ConflictError('This key was used for another listing.', { reason: 'PARTNER_STATE_CHANGED' });
  }

  assertVersion(expectedVersion: number): void {
    if (this.current.version !== expectedVersion)
      throw new ConflictError('Review the latest listing version.', { reason: 'PARTNER_STATE_CHANGED' });
  }

  /** `expectedStock` is what the seller saw: a sale in the meantime must not be overwritten. */
  edit(content: IListingContent, cover: IListingPhoto, expectedStock: number | undefined): void {
    this.assertIn(EDITABLE);
    if (content.stock !== this.current.stock && expectedStock !== this.current.stock)
      throw new ConflictError('Available stock changed. Refresh before recording an inventory correction.', {
        reason: 'STOCK_CHANGED',
      });
    this.change({ ...content, imageUrl: cover.url, status: 'draft' });
  }

  submit(): void {
    this.assertIn(SUBMITTABLE);
    this.change({ status: 'review' });
  }

  hide(): void {
    this.assertIn(HIDEABLE);
    this.change({ status: 'hidden' });
  }

  moderate(action: ModerationAction): void {
    const { from, to } = MODERATION[action];
    this.assertIn(from);
    this.change({ status: to });
  }

  private assertIn(statuses: readonly ListingStatus[]): void {
    if (!statuses.includes(this.current.status))
      throw new ConflictError('This listing action is unavailable.', { reason: 'PARTNER_STATE_CHANGED' });
  }

  private change(changes: Partial<IListingProps>): void {
    this.current = { ...this.current, ...changes, version: this.current.version + 1 };
  }
}

/** The whole offer: every unit at its price. */
export const listingValueVnd = ({ priceVnd, stock }: Pick<IListingContent, 'priceVnd' | 'stock'>): number =>
  priceVnd * stock;

/** One used model is one unit, shown from at least three different sides. */
const MIN_PREOWNED_VIEWS = 3;

export const assertShowsUnit = (
  { condition, stock }: Pick<IListingContent, 'condition' | 'stock'>,
  photos: readonly IListingPhoto[],
): void => {
  const views = new Set(photos.map(({ sha256 }) => sha256)).size;
  if (condition === 'preowned' && (stock > 1 || views < MIN_PREOWNED_VIEWS))
    throw new InvalidRequestError('A unique preowned model needs three distinct actual views.', {
      reason: 'PARTNER_PHOTOS_INVALID',
    });
};
