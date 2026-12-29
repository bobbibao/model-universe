import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError, InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import { ProductChangesFacade } from '../../../../../catalog/products/index.js';
import type { INewProductChange, IProductChange } from '../../../domain/product-change.js';
import {
  type IProductChangeRepository,
  PRODUCT_CHANGE_REPOSITORY,
} from '../../ports/product-change.repository.interface.js';
import { type IProposalRepository, PROPOSAL_REPOSITORY } from '../../ports/proposal.repository.interface.js';
import { ChangeRecorder, type IRecordedChange } from '../../services/change.recorder.js';
import { UndoChangeCommand } from './undo-change.command.js';

type Undone = Pick<INewProductChange, 'after' | 'before'> & Partial<Pick<INewProductChange, 'contentVersion'>>;

@CommandHandler(UndoChangeCommand)
export class UndoChangeHandler implements ICommandHandler<UndoChangeCommand> {
  constructor(
    private readonly recorder: ChangeRecorder,
    @Inject(PRODUCT_CHANGE_REPOSITORY) private readonly changes: IProductChangeRepository,
    @Inject(PROPOSAL_REPOSITORY) private readonly proposals: IProposalRepository,
    private readonly products: ProductChangesFacade,
  ) {}

  execute({ changeId, requester }: UndoChangeCommand): Promise<IRecordedChange> {
    const { userId } = requester.by;
    return this.recorder.once({ ...requester, kind: 'undo', input: { changeId } }, async (transaction) => {
      const found = await this.changes.lock(changeId, transaction);
      if (found?.change.userId !== userId) throw new NotFoundError('The change was not found.');
      if (found.isUndone) throw new ConflictError('The change was undone already.', { reason: 'ALREADY_UNDONE' });
      const { change } = found;
      return { productId: change.productId, undoesId: changeId, ...(await this.undo(change, userId, transaction)) };
    });
  }

  private async undo(
    { id, kind, productId, before, contentVersion }: IProductChange,
    userId: number,
    transaction: ITransaction,
  ): Promise<Undone> {
    switch (kind) {
      case 'add':
        await this.products.withdrawDraft(productId, contentVersion ?? '', userId, transaction);
        return { before: { isWaitingForAdmin: true }, after: { isWaitingForAdmin: false } };
      case 'edit':
        // What the change wrote down of the product, field by field.
        return this.products.editContent(productId, before, contentVersion ?? '', userId, transaction);
      case 'propose_price':
      case 'propose_stock':
        return this.withdraw(id, userId, transaction);
      case 'undo':
        throw new InvalidRequestError('This change is an undo itself. Make the change again instead.', {
          reason: 'UNDO_OF_UNDO',
        });
    }
  }

  private async withdraw(changeId: number, userId: number, transaction: ITransaction): Promise<Undone> {
    const proposal = await this.proposals.lock({ changeId }, transaction);
    if (!proposal) throw new Error(`Change ${changeId} has no proposal.`);
    const { state } = proposal.props;
    proposal.end('undone', userId, new Date());
    await this.proposals.save(proposal, transaction);
    return { before: { state }, after: { state: proposal.props.state } };
  }
}
