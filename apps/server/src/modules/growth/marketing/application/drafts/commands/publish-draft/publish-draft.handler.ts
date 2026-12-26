import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { Ad } from '../../../../domain/ads/ad.entity.js';
import { DAY_MS } from '../../../../domain/ads/budget.policy.js';
import {
  adCapability,
  type AdPlatformName,
  campaignKind,
  type GrowthCapability,
} from '../../../../domain/shared/capability.js';
import { assertPublishable } from '../../../../domain/drafts/draft-publication.policy.js';
import {
  adPlatformOf,
  adRefOf,
  type IMarketingDraft,
  postRefOf,
  textsOf,
} from '../../../../domain/drafts/marketing-draft.js';
import type { IMarketingPost } from '../../../../domain/posts/marketing-post.js';
import { postLink } from '../../../../domain/campaigns/tracked-link.js';
import {
  CAMPAIGN_REPOSITORY,
  type ICampaignRepository,
} from '../../../campaigns/ports/campaign.repository.interface.js';
import { DRAFT_REPOSITORY, type IDraftRepository } from '../../ports/draft.repository.interface.js';
import { type IMarketingOptions, MARKETING_OPTIONS } from '../../../shared/ports/marketing-options.interface.js';
import { type IMarketingRecords, MARKETING_RECORDS } from '../../../shared/ports/marketing-records.interface.js';
import { type IPostRepository, POST_REPOSITORY } from '../../../posts/ports/post.repository.interface.js';
import { AdDelivery } from '../../../ads/services/ad.delivery.js';
import { AdOpener } from '../../../ads/services/ad.opener.js';
import { MarketingMediaFinder } from '../../../media/services/marketing-media.finder.js';
import { PostPublisher } from '../../../posts/services/post.publisher.js';
import { PublishDraftCommand } from './publish-draft.command.js';

interface IToSend {
  readonly post?: IMarketingPost;
  readonly ad?: Ad;
  readonly mediaUrls: readonly string[];
}

@CommandHandler(PublishDraftCommand)
export class PublishDraftHandler implements ICommandHandler<PublishDraftCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(MARKETING_RECORDS) private readonly records: IMarketingRecords,
    @Inject(DRAFT_REPOSITORY) private readonly drafts: IDraftRepository,
    @Inject(CAMPAIGN_REPOSITORY) private readonly campaigns: ICampaignRepository,
    @Inject(POST_REPOSITORY) private readonly posts: IPostRepository,
    @Inject(MARKETING_OPTIONS) private readonly options: IMarketingOptions,
    private readonly media: MarketingMediaFinder,
    private readonly opener: AdOpener,
    private readonly delivery: AdDelivery,
    private readonly publisher: PostPublisher,
  ) {}

  async execute({ draftId }: PublishDraftCommand): Promise<void> {
    const found = await this.drafts.find(draftId);
    const drawn = found?.status === 'draft' ? await this.media.drawPhotosOf(found.content) : new Map<string, string>();
    const toSend = await this.unitOfWork.run((transaction) => this.save(draftId, drawn, transaction));
    if (toSend?.post) await this.publisher.publish(toSend.post, toSend.mediaUrls);
    if (toSend?.ad) await this.delivery.create(toSend.ad);
  }

  /** `null` when the draft was sent before. */
  private async save(
    draftId: number,
    drawn: ReadonlyMap<string, string>,
    transaction: ITransaction,
  ): Promise<IToSend | null> {
    await this.records.serialize(transaction);
    const draft = await this.drafts.lock(draftId, transaction);
    if (!draft) throw new NotFoundError('The draft was not found.');
    if (draft.status === 'submitted') return null;
    const now = new Date();
    assertPublishable(draft.content, now);
    const platform = adPlatformOf(draft.content);
    if (platform) this.delivery.assertConnected(platform);
    else this.publisher.assertConnected();
    const mediaUrls = await this.media.listOfDraft(draft.content, drawn, transaction);
    await this.addCampaign(draft, platform, now, transaction);
    await this.drafts.markSubmitted(draft.id, transaction);
    return platform
      ? { ad: await this.openAd(draft, platform, mediaUrls[0] ?? null, now, transaction), mediaUrls }
      : { post: await this.addPost(draft, mediaUrls[0] ?? null, transaction), mediaUrls };
  }

  private async addCampaign(
    { ref, content }: IMarketingDraft,
    platform: AdPlatformName | null,
    now: Date,
    transaction: ITransaction,
  ): Promise<void> {
    const channels: GrowthCapability[] = [platform ? adCapability(platform) : 'facebook_post'];
    const startsAt = (platform ? content.startsAt : content.scheduledAt) ?? now;
    await this.campaigns.add(
      {
        ref,
        name: content.name,
        kind: campaignKind(channels),
        channels,
        objective: content.objective === 'conversions' ? 'sales' : 'traffic',
        // An ad waits for the admin to start it.
        status: platform ? 'paused' : 'active',
        startsAt,
        endsAt: new Date(startsAt.getTime() + content.durationDays * DAY_MS),
        budgetVnd: platform ? content.dailyBudgetVnd * content.durationDays : 0,
        threadId: null,
        agentActionId: null,
      },
      transaction,
    );
  }

  private async addPost(
    { ref, content }: IMarketingDraft,
    imageUrl: string | null,
    transaction: ITransaction,
  ): Promise<IMarketingPost> {
    const post: IMarketingPost = {
      ref: postRefOf(ref),
      campaignRef: ref,
      message: content.message,
      link: postLink(this.options.shopPublicUrl, content.linkPath, ref),
      imageUrl,
      status: 'publishing',
      scheduledAt: content.scheduledAt,
      publishedAt: null,
      externalId: null,
      agentActionId: null,
    };
    await this.posts.add(post, transaction);
    return post;
  }

  private openAd(
    { ref, content }: IMarketingDraft,
    platform: AdPlatformName,
    mediaUrl: string | null,
    now: Date,
    transaction: ITransaction,
  ): Promise<Ad> {
    const { objective, dailyBudgetVnd, durationDays: days, linkPath, startsAt } = content;
    const ad = Ad.create({
      ref: adRefOf(ref),
      campaignRef: ref,
      platform,
      objective,
      dailyBudgetVnd,
      days,
      startsAt: startsAt ?? now,
      linkPath,
      creative: { ...textsOf(content), mediaUrl },
      agentActionId: null,
    });
    return this.opener.open(ad, now, transaction);
  }
}
