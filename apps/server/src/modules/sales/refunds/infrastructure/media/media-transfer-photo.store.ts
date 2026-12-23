import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { MediaFacade } from '../../../../catalog/media/index.js';
import type { ITransferPhotoStore } from '../../application/ports/transfer-photo.store.interface.js';
import type { ITransferPhoto } from '../../domain/refund.entity.js';

@Injectable()
export class MediaTransferPhotoStore implements ITransferPhotoStore {
  constructor(private readonly media: MediaFacade) {}

  async attach(
    photoIds: readonly number[],
    uploaderUserId: number,
    refundId: number,
    transaction: ITransaction,
  ): Promise<ITransferPhoto[]> {
    const subject = { purpose: 'refund_transfer', recordId: refundId } as const;
    const files = await this.media.attach(photoIds, subject, uploaderUserId, transaction);
    return files.map(({ id, sha256 }) => ({ id, sha256 }));
  }
}
