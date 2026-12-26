import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IDraftRepository } from '../../../application/drafts/ports/draft.repository.interface.js';
import type { IDraftContent, IMarketingDraft } from '../../../domain/drafts/marketing-draft.js';
import { readDraftContent } from './draft-content.schema.js';
import { MarketingDraftModel } from './marketing-draft.model.js';

export const toDraft = (row: MarketingDraftModel): IMarketingDraft => ({
  id: row.id as number,
  ref: row.ref,
  createdByUserId: row.createdByUserId,
  status: row.status,
  content: readDraftContent(row.input),
  updatedAt: row.updatedAt as Date,
});

@Injectable()
export class SequelizeDraftRepository implements IDraftRepository {
  async add(ref: string, content: IDraftContent, createdByUserId: number): Promise<IMarketingDraft> {
    return toDraft(await MarketingDraftModel.create({ ref, createdByUserId, status: 'draft', input: content }));
  }

  async find(id: number): Promise<IMarketingDraft | null> {
    const row = await MarketingDraftModel.findByPk(id);
    return row && toDraft(row);
  }

  async lock(id: number, transaction: ITransaction): Promise<IMarketingDraft | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await MarketingDraftModel.findByPk(id, {
      transaction: inTransaction,
      lock: inTransaction.LOCK.UPDATE,
    });
    return row && toDraft(row);
  }

  async saveContent(id: number, content: IDraftContent, transaction: ITransaction): Promise<void> {
    await MarketingDraftModel.update(
      { input: content },
      { where: { id }, transaction: toSequelizeTransaction(transaction) },
    );
  }

  async markSubmitted(id: number, transaction: ITransaction): Promise<void> {
    await MarketingDraftModel.update(
      { status: 'submitted' },
      { where: { id }, transaction: toSequelizeTransaction(transaction) },
    );
  }

  async reopen(ref: string, transaction: ITransaction): Promise<boolean> {
    const [reopened] = await MarketingDraftModel.update(
      { status: 'draft' },
      { where: { ref }, transaction: toSequelizeTransaction(transaction) },
    );
    return reopened > 0;
  }
}
