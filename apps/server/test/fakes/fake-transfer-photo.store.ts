import { NotFoundError } from '#common/domain/errors.js';
import type { ITransferPhotoStore } from '#modules/sales/refunds/application/ports/transfer-photo.store.interface.js';
import type { ITransferPhoto } from '#modules/sales/refunds/domain/refund.entity.js';

/** Private photos as the media module will offer them, after it checked the files. */
export class FakeTransferPhotoStore implements ITransferPhotoStore {
  private readonly photos = new Map<number, { readonly uploaderUserId: number; refundId: number | null }>();

  upload(uploaderUserId: number): number {
    const id = this.photos.size + 1;
    this.photos.set(id, { uploaderUserId, refundId: null });
    return id;
  }

  attach(photoIds: readonly number[], uploaderUserId: number, refundId: number): Promise<ITransferPhoto[]> {
    const found = photoIds.map((id) => ({ id, photo: this.photos.get(id) }));
    const isMissing = found.some(
      ({ photo }) => photo?.uploaderUserId !== uploaderUserId || (photo.refundId ?? refundId) !== refundId,
    );
    if (isMissing) return Promise.reject(new NotFoundError('The photo was not found or belongs to another refund.'));
    for (const { photo } of found) photo!.refundId = refundId;
    return Promise.resolve(photoIds.map((id) => ({ id, sha256: `sha-of-photo-${id}` })));
  }
}
