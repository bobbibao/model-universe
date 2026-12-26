import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError } from '#common/domain/errors.js';
import type { TradeInService } from '../../../domain/shared/trade-in-asset.js';
import {
  EVIDENCE_STORE,
  type IEvidenceFile,
  type IEvidenceStore,
} from '../../shared/ports/evidence.store.interface.js';

const MIN_VIEWS = 3;

/** The files of a new request: at least three different views of the real unit. */
@Injectable()
export class UnitPhotosBinder {
  constructor(@Inject(EVIDENCE_STORE) private readonly evidence: IEvidenceStore) {}

  async bind(
    fileIds: readonly number[],
    ownerUserId: number,
    { service, entityId }: { readonly service: TradeInService; readonly entityId: number },
    transaction: ITransaction,
  ): Promise<{ readonly photos: readonly IEvidenceFile[]; readonly hasVideo: boolean }> {
    const files = await this.evidence.bind(fileIds, ownerUserId, { purpose: service, entityId }, transaction);
    const photos = files.filter(({ mimeType }) => !mimeType.startsWith('video/'));
    if (new Set(photos.map(({ sha256 }) => sha256)).size < MIN_VIEWS)
      throw new InvalidRequestError('Upload at least three different photos of the real unit.', {
        reason: 'TRADE_IN_PHOTOS_INVALID',
      });
    return { photos, hasVideo: photos.length < files.length };
  }
}
