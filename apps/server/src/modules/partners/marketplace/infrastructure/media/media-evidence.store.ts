import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { MediaFacade } from '../../../../catalog/media/index.js';
import type {
  IEvidenceFile,
  IEvidenceStore,
  PartnerEvidencePurpose,
} from '../../application/shared/ports/evidence.store.interface.js';

@Injectable()
export class MediaEvidenceStore implements IEvidenceStore {
  constructor(private readonly media: MediaFacade) {}

  async bind(
    ids: readonly number[],
    ownerUserId: number,
    purpose: PartnerEvidencePurpose,
    partnerId: number,
    transaction: ITransaction,
  ): Promise<void> {
    await this.media.attach(ids, { purpose, recordId: partnerId }, ownerUserId, transaction);
  }

  async list(uploaderUserId: number, purpose: PartnerEvidencePurpose, partnerId: number): Promise<IEvidenceFile[]> {
    const files = await this.media.listOf({ purpose, recordId: partnerId }, { uploaderUserId });
    return files.map(({ id, uploadedByUserId, originalName, mimeType, sizeBytes, sha256, createdAt }) => ({
      id,
      ownerUserId: uploadedByUserId,
      originalName,
      mimeType,
      sizeBytes,
      sha256,
      createdAt,
    }));
  }
}
