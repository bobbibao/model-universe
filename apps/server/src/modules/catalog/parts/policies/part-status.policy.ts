import { ConflictError } from '#common/domain/errors.js';
import type { IPartDefect } from './part-sheet.js';

export const PART_STATUSES = ['draft', 'selling', 'hidden', 'discontinued'] as const;
export type PartStatus = (typeof PART_STATUSES)[number];
/** What people see: a part on sale without units left is sold out. */
export const SHOWN_STATUSES = [...PART_STATUSES, 'sold_out'] as const;
export type ShownStatus = (typeof SHOWN_STATUSES)[number];

/**
 * Sold out follows the stock and is never stored. So new units put a part on sale again only when it was sold out, never
 * one that somebody hid or took out of the shop.
 */
export const shownStatusOf = (status: PartStatus, stock: number): ShownStatus =>
  status === 'selling' && stock <= 0 ? 'sold_out' : status;

export interface IPublishedPart {
  /** The main photo shows the part itself: somebody uploaded it to the shop. */
  readonly hasRealPhoto: boolean;
  readonly listPriceVnd: number;
  readonly isDefectRequired: boolean;
  readonly defect: IPartDefect | null;
}

/** A draft was never on sale. What was, is hidden or taken out of the shop instead. */
export const assertStatusChange = (from: PartStatus, to: PartStatus): void => {
  if (to === 'draft' && from !== 'draft')
    throw new ConflictError('Hide the part instead: it was on sale already.', { reason: 'PART_NOT_DRAFT' });
};

export const assertPublishable = ({ hasRealPhoto, listPriceVnd, isDefectRequired, defect }: IPublishedPart): void => {
  if (!hasRealPhoto)
    throw new ConflictError('A part needs a real photo before it goes on sale.', { reason: 'PART_PHOTO_REQUIRED' });
  if (listPriceVnd < 1)
    throw new ConflictError('A part needs a price before it goes on sale.', { reason: 'PART_PRICE_REQUIRED' });
  if (isDefectRequired && !defect)
    throw new ConflictError('Say where the defect is, how bad it is and what it changes.', {
      reason: 'PART_DEFECT_REQUIRED',
    });
};
