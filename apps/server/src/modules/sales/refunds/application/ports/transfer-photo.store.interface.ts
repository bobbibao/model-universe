import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { ITransferPhoto } from '../../domain/refund.entity.js';

/**
 * Photos of transfers, in the private storage of the media module. It checks them when they are uploaded, as
 * `EvidenceService` of the first shop: JPG, PNG or WebP by content, at most 10 MB, with a SHA-256. A customer never reads
 * one.
 */
export interface ITransferPhotoStore {
  /**
   * Gives the photos to this refund for good. `NotFoundError` when one does not exist, was uploaded by somebody else or
   * belongs to another refund.
   */
  attach(
    photoIds: readonly number[],
    uploaderUserId: number,
    refundId: number,
    transaction: ITransaction,
  ): Promise<ITransferPhoto[]>;
}

export const TRANSFER_PHOTO_STORE = Symbol('TRANSFER_PHOTO_STORE');
