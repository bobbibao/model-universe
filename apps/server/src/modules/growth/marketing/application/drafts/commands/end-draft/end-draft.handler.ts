import { Inject } from '@nestjs/common';
import { CommandBus, CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { postRefOf } from '../../../../domain/drafts/marketing-draft.js';
import { DRAFT_REPOSITORY, type IDraftRepository } from '../../ports/draft.repository.interface.js';
import { type IPostRepository, POST_REPOSITORY } from '../../../posts/ports/post.repository.interface.js';
import { PostPublisher } from '../../../posts/services/post.publisher.js';
import { EndCampaignCommand } from '../../../campaigns/commands/end-campaign/end-campaign.command.js';
import { EndDraftCommand } from './end-draft.command.js';

@CommandHandler(EndDraftCommand)
export class EndDraftHandler implements ICommandHandler<EndDraftCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(DRAFT_REPOSITORY) private readonly drafts: IDraftRepository,
    @Inject(POST_REPOSITORY) private readonly posts: IPostRepository,
    private readonly publisher: PostPublisher,
    private readonly commandBus: CommandBus,
  ) {}

  async execute({ draftId, byUserId }: EndDraftCommand): Promise<void> {
    const draft = await this.drafts.find(draftId);
    if (draft?.status !== 'submitted') throw new NotFoundError('No campaign was sent from this draft.');
    const post = await this.unitOfWork.run((transaction) => this.posts.lock(postRefOf(draft.ref), transaction));
    const isPlanned = post?.status === 'scheduled' && post.scheduledAt !== null && post.scheduledAt > new Date();
    if (post && (isPlanned || post.status === 'publishing')) await this.publisher.remove(post.ref);
    await this.commandBus.execute(new EndCampaignCommand(draft.ref, byUserId));
  }
}
