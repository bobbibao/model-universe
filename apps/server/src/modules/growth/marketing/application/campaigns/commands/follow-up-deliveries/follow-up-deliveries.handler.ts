import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AD_REPOSITORY, type IAdRepository } from '../../../ads/ports/ad.repository.interface.js';
import { type IPostRepository, POST_REPOSITORY } from '../../../posts/ports/post.repository.interface.js';
import { AdDelivery } from '../../../ads/services/ad.delivery.js';
import { UnsentWithdrawer } from '../../services/unsent.withdrawer.js';
import { FollowUpDeliveriesCommand } from './follow-up-deliveries.command.js';

/** Longer than any request to a platform takes. */
const ABANDONED_AFTER_MS = 10 * 60_000;

@CommandHandler(FollowUpDeliveriesCommand)
export class FollowUpDeliveriesHandler implements ICommandHandler<FollowUpDeliveriesCommand> {
  constructor(
    @Inject(AD_REPOSITORY) private readonly ads: IAdRepository,
    @Inject(POST_REPOSITORY) private readonly posts: IPostRepository,
    private readonly delivery: AdDelivery,
    private readonly withdrawer: UnsentWithdrawer,
  ) {}

  async execute(): Promise<void> {
    await this.delivery.stop(await this.ads.listPendingStops());
    const before = new Date(Date.now() - ABANDONED_AFTER_MS);
    // Whatever the platform has of it is paused, and nobody can start it.
    for (const { props } of await this.ads.listCreatingSince(before)) await this.withdrawer.withdrawAd(props.ref);
    await this.posts.giveUpPublishing(before);
  }
}
