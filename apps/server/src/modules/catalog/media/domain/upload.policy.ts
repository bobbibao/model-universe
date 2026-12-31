import { ForbiddenError, InvalidRequestError } from '#common/domain/errors.js';
import { type FileType, isPicture } from './file-type.js';

const MEGABYTE = 1024 * 1024;
const MAX_PICTURE_BYTES = 10 * MEGABYTE;
const MAX_VIDEO_BYTES = 100 * MEGABYTE;
const MAX_REVIEW_VIDEO_BYTES = 50 * MEGABYTE;

/** What a private file is for. The module that owns the record attaches it. */
export const FILE_PURPOSES = [
  'reservation_payment',
  'buyback',
  'buyback_inspection',
  'pawn',
  'pawn_settlement',
  'partner_verification',
  'partner_bank',
  'loyalty_claim',
  'return',
  'refund_transfer',
  /** Private until the review is saved; then everybody sees a copy. */
  'review',
] as const;
export type FilePurpose = (typeof FILE_PURPOSES)[number];

/** A video shows the condition of goods better than photos: of a buyback, its inspection, an opened return and a review. */
const TAKES_VIDEO: ReadonlySet<FilePurpose> = new Set<FilePurpose>([
  'buyback',
  'buyback_inspection',
  'return',
  'loyalty_claim',
  'review',
]);
/** The shop's own papers. A customer uploads none, and reads one only when its module allows it. */
const OF_THE_SHOP: ReadonlySet<FilePurpose> = new Set<FilePurpose>(['buyback_inspection', 'refund_transfer']);

export const isOfTheShop = (purpose: FilePurpose): boolean => OF_THE_SHOP.has(purpose);

export const assertMayUpload = (purpose: FilePurpose, isAdmin: boolean): void => {
  if (isOfTheShop(purpose) && !isAdmin) throw new ForbiddenError('You are not permitted to upload this file.');
};

/** The type of a file that is taken for this purpose; an error for any other file. */
export const acceptedType = (
  purpose: FilePurpose,
  { mimeType, sizeBytes }: { readonly mimeType: FileType | null; readonly sizeBytes: number },
): FileType => {
  if (mimeType === null || !(isPicture(mimeType) || TAKES_VIDEO.has(purpose)))
    throw new InvalidRequestError(
      TAKES_VIDEO.has(purpose)
        ? 'Choose a JPG, PNG or WebP photo, or an MP4, WebM or MOV video.'
        : 'Choose a JPG, PNG or WebP photo.',
      { reason: 'FILE_TYPE' },
    );
  const maxVideoBytes = purpose === 'review' ? MAX_REVIEW_VIDEO_BYTES : MAX_VIDEO_BYTES;
  if (sizeBytes < 1 || sizeBytes > (isPicture(mimeType) ? MAX_PICTURE_BYTES : maxVideoBytes))
    throw new InvalidRequestError(`A photo has at most 10 MB, a video ${maxVideoBytes / MEGABYTE} MB.`, {
      reason: 'FILE_SIZE',
    });
  return mimeType;
};
