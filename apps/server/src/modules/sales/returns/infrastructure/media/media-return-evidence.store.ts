import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { type IPrivateFile, MediaFacade } from '../../../../catalog/media/index.js';
import type { IReturnEvidence, IReturnEvidenceStore } from '../../application/ports/return-evidence.store.interface.js';

const subjectOf = (returnId: number) => ({ purpose: 'return', recordId: returnId }) as const;
const toEvidence = ({ id, originalName, mimeType }: IPrivateFile): IReturnEvidence => ({ id, originalName, mimeType });

@Injectable()
export class MediaReturnEvidenceStore implements IReturnEvidenceStore {
  constructor(private readonly media: MediaFacade) {}

  async attach(
    fileIds: readonly number[],
    returnId: number,
    customerUserId: number,
    transaction: ITransaction,
  ): Promise<IReturnEvidence[]> {
    return (await this.media.attach(fileIds, subjectOf(returnId), customerUserId, transaction)).map(toEvidence);
  }

  async list(returnId: number): Promise<IReturnEvidence[]> {
    return (await this.media.listOf(subjectOf(returnId))).map(toEvidence);
  }
}
