import type { components, paths } from '@mu/api-client';
import type { AnswerOf } from '@/lib/api-answer';
import { ApiProblem } from '@/lib/visitor-api';

export type ListingList = AnswerOf<'/api/v1/partners/listings'>;
export type Listing = AnswerOf<'/api/v1/partners/listings/{listingId}'>;
export type ListingPhoto = Listing['photos'][number];
export type ListingContent = paths['/api/v1/partners/listings']['post']['requestBody']['content']['application/json'];
export type ListingStep =
  paths['/api/v1/partners/listings/{listingId}/actions']['post']['requestBody']['content']['application/json'];
export type GuaranteeStep =
  paths['/api/v1/partners/listings/{listingId}/guarantee']['post']['requestBody']['content']['application/json'];
export type Guarantees = AnswerOf<'/api/v1/partners/listings/{listingId}/guarantee'>;
export type Guarantee = Guarantees['guarantees'][number];

export const PHOTO_TYPES = 'image/jpeg,image/png,image/webp';
export const MAX_PHOTOS = 10;

export const STATUS_LOOK = {
  draft: 'draft',
  review: 'pending',
  rejected: 'warning',
  approved: 'active',
  published: 'delivered',
  hidden: 'cancelled',
} as const satisfies Record<Listing['status'], string>;

const EDITABLE: ReadonlySet<Listing['status']> = new Set(['draft', 'rejected', 'hidden', 'approved']);
export const canEdit = ({ status }: Listing): boolean => EDITABLE.has(status);
export const canSubmit = ({ status }: Listing): boolean => status === 'draft' || status === 'rejected';
export const canWithdraw = ({ status }: Listing): boolean => status !== 'hidden';

/** Accepted terms the shop still holds money for, or waits for: the goods cannot change until they are settled. */
export const isOpenGuarantee = ({ isCancelled, transfers }: Guarantee): boolean =>
  !isCancelled && transfers.every(({ kind }) => kind !== 'refund');

/**
 * What the shop wrote when it asked for changes or hid the listing. Only the step that put the listing where it is
 * counts: a later withdrawal of the seller does not bring back an older note.
 */
export const shopNoteOf = ({ status, events }: Listing): string | null => {
  if (status !== 'rejected' && status !== 'hidden') return null;
  const last = events.toSorted((a, b) => b.id - a.id).find(({ action }) => action !== 'edited');
  if (last?.action !== 'reject' && last?.action !== 'hide') return null;
  const { reason } = last.details;
  return typeof reason === 'string' && reason !== '' ? reason : null;
};

/** "One per line" of a text field. */
export const linesOf = (text: string): string[] =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');

/** Pictures of the goods the seller agreed to publish. */
export const uploadPhotos = async (files: readonly File[]): Promise<readonly ListingPhoto[]> => {
  const form = new FormData();
  form.append('publicationConsent', 'true');
  for (const file of files) form.append('files', file);
  // The client sends JSON only, and the API describes no body for this upload.
  const response = await fetch('/api/v1/partners/listings/photos', { method: 'POST', body: form });
  if (response.ok) return (await response.json()) as ListingPhoto[];
  const refusal = (await response.json().catch(() => undefined)) as components['schemas']['ApiError'] | undefined;
  throw new ApiProblem(response, refusal);
};
