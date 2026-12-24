import { randomUUID } from 'node:crypto';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { DRAFT_REPOSITORY, type IDraftRepository } from '../../ports/draft.repository.interface.js';
import { SaveDraftCommand } from './save-draft.command.js';

@CommandHandler(SaveDraftCommand)
export class SaveDraftHandler implements ICommandHandler<SaveDraftCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(DRAFT_REPOSITORY) private readonly drafts: IDraftRepository,
  ) {}

  async execute({ content, byUserId, draftId }: SaveDraftCommand): Promise<number> {
    if (draftId === undefined) return (await this.drafts.add(`adm-${randomUUID()}`, content, byUserId)).id;
    await this.unitOfWork.run(async (transaction) => {
      const draft = await this.drafts.lock(draftId, transaction);
      if (!draft) throw new NotFoundError('The draft was not found.');
      if (draft.status === 'submitted')
        throw new ConflictError('This was sent already. Write a new draft.', { reason: 'DRAFT_SUBMITTED' });
      await this.drafts.saveContent(draftId, content, transaction);
    });
    return draftId;
  }
}
