import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { type IPrivateFile, MediaFacade } from '../../../../catalog/media/index.js';
import {
  BUYBACK_REPOSITORY,
  type IBuybackRepository,
} from '../../application/buybacks/ports/buyback.repository.interface.js';
import type {
  IEvidenceFile,
  IEvidenceStore,
  IEvidenceSubject,
  TradeInEvidencePurpose,
} from '../../application/shared/ports/evidence.store.interface.js';
import { type IPawnRepository, PAWN_REPOSITORY } from '../../application/pawns/ports/pawn.repository.interface.js';

const toEvidence = ({
  id,
  originalName,
  mimeType,
  purpose,
  sizeBytes,
  sha256,
  createdAt,
}: IPrivateFile): IEvidenceFile => ({
  id,
  originalName,
  mimeType,
  purpose: purpose as TradeInEvidencePurpose,
  sizeBytes,
  sha256,
  createdAt,
});

const toSubject = ({ purpose, entityId }: IEvidenceSubject) => ({ purpose, recordId: entityId });

@Injectable()
export class MediaEvidenceStore implements IEvidenceStore, OnModuleInit {
  constructor(
    private readonly media: MediaFacade,
    @Inject(BUYBACK_REPOSITORY) private readonly buybacks: IBuybackRepository,
    @Inject(PAWN_REPOSITORY) private readonly pawns: IPawnRepository,
  ) {}

  /** Customers see the recordings of their inspection and the papers of their settlement, which staff uploaded. */
  onModuleInit(): void {
    this.media.letRead({
      purpose: 'buyback_inspection',
      canRead: async (id, userId) => (await this.buybacks.find(id))?.props.userId === userId,
    });
    this.media.letRead({
      purpose: 'pawn_settlement',
      canRead: async (id, userId) => (await this.pawns.find(id))?.props.userId === userId,
    });
  }

  async bind(
    ids: readonly number[],
    ownerUserId: number,
    subject: IEvidenceSubject,
    transaction: ITransaction,
  ): Promise<IEvidenceFile[]> {
    return (await this.media.attach(ids, toSubject(subject), ownerUserId, transaction)).map(toEvidence);
  }

  async list(subject: IEvidenceSubject, ownerUserId?: number, transaction?: ITransaction): Promise<IEvidenceFile[]> {
    const files = await this.media.listOf(toSubject(subject), {
      ...(ownerUserId !== undefined && { uploaderUserId: ownerUserId }),
      ...(transaction && { transaction }),
    });
    return files.map(toEvidence);
  }

  async listByIds(ids: readonly number[], transaction: ITransaction): Promise<IEvidenceFile[]> {
    return (await this.media.listByIds(ids, transaction)).map(toEvidence);
  }
}
