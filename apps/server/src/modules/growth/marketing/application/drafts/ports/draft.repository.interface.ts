import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IDraftContent, IMarketingDraft } from '../../../domain/drafts/marketing-draft.js';

export interface IDraftRepository {
  add(ref: string, content: IDraftContent, createdByUserId: number): Promise<IMarketingDraft>;
  find(id: number): Promise<IMarketingDraft | null>;
  lock(id: number, transaction: ITransaction): Promise<IMarketingDraft | null>;
  saveContent(id: number, content: IDraftContent, transaction: ITransaction): Promise<void>;
  markSubmitted(id: number, transaction: ITransaction): Promise<void>;
  /** Its ad or post was never created, so it can be sent again. `false` when no draft has this reference. */
  reopen(ref: string, transaction: ITransaction): Promise<boolean>;
}

export const DRAFT_REPOSITORY = Symbol('DRAFT_REPOSITORY');
