import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { Ad } from '../../../domain/ad.entity.js';
import type { AgentWrite, IAdRequest, ICampaignRequest, IPostRequest } from '../../../domain/agent-write.js';
import { DAY_MS, startOf } from '../../../domain/budget.policy.js';
import { campaignKind } from '../../../domain/capability.js';
import { type IMarketingPost, publishTime } from '../../../domain/marketing-post.js';
import { postLink } from '../../../domain/tracked-link.js';
import { AD_REPOSITORY, type IAdRepository } from '../../ports/ad.repository.interface.js';
import { CAMPAIGN_REPOSITORY, type ICampaignRepository } from '../../ports/campaign.repository.interface.js';
import { type IMarketingOptions, MARKETING_OPTIONS } from '../../ports/marketing-options.interface.js';
import { type IPostRepository, POST_REPOSITORY } from '../../ports/post.repository.interface.js';
import { AdBudgetChanger } from '../../services/ad-budget.changer.js';
import { AdDelivery } from '../../services/ad.delivery.js';
import { AdOpener } from '../../services/ad.opener.js';
import { AgentWriteGate } from '../../services/agent-write.gate.js';
import { MarketingMediaFinder } from '../../services/marketing-media.finder.js';
import { PostPublisher } from '../../services/post.publisher.js';
import { type AgentWriteResult, ApplyAgentWriteCommand, type IAppliedWrite } from './apply-agent-write.command.js';

/** What was written, and what the platform still has to do after the transaction. */
interface IWritten extends IAppliedWrite {
  readonly send?: () => Promise<unknown>;
}
type WriteOf<TKind extends AgentWrite['kind']> = Extract<AgentWrite, { readonly kind: TKind }>;

@CommandHandler(ApplyAgentWriteCommand)
export class ApplyAgentWriteHandler implements ICommandHandler<ApplyAgentWriteCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(CAMPAIGN_REPOSITORY) private readonly campaigns: ICampaignRepository,
    @Inject(POST_REPOSITORY) private readonly posts: IPostRepository,
    @Inject(AD_REPOSITORY) private readonly ads: IAdRepository,
    @Inject(MARKETING_OPTIONS) private readonly options: IMarketingOptions,
    private readonly gate: AgentWriteGate,
    private readonly media: MarketingMediaFinder,
    private readonly opener: AdOpener,
    private readonly budgets: AdBudgetChanger,
    private readonly delivery: AdDelivery,
    private readonly publisher: PostPublisher,
  ) {}

  async execute({ write, isGranted, agentActionId }: ApplyAgentWriteCommand): Promise<AgentWriteResult> {
    const now = new Date();
    const result = await this.unitOfWork.run(async (transaction) => {
      const decision = await this.gate.decide(write, isGranted, now, transaction);
      return decision.isAllowed
        ? { decision, written: await this.write(write, now, agentActionId, transaction) }
        : { refusal: decision.refusal };
    });
    if (result.refusal) return { isApplied: false, refusal: result.refusal };
    const {
      decision: { approval, capabilities },
      written: { detail, undo, send },
    } = result;
    await send?.();
    return { isApplied: true, approval, capabilities, detail, undo };
  }

  private write(write: AgentWrite, now: Date, agentActionId: number, transaction: ITransaction): Promise<IWritten> {
    switch (write.kind) {
      case 'create_campaign':
        return this.createCampaign(write.campaign, now, agentActionId, transaction);
      case 'create_post':
        return this.createPost(write.post, now, agentActionId, transaction);
      case 'create_ad':
        return this.createAd(write.ad, now, agentActionId, transaction);
      case 'activate_ad':
        return this.activate(write.adRef, now, transaction);
      case 'pause_ad':
        return this.pause(write.adRef, transaction);
      case 'change_budget':
        return this.changeBudget(write, now, agentActionId, transaction);
      case 'change_objective':
        return this.changeObjective(write, transaction);
    }
  }

  private async createCampaign(
    { days, ...campaign }: ICampaignRequest,
    now: Date,
    agentActionId: number,
    transaction: ITransaction,
  ): Promise<IWritten> {
    const { ref, channels } = campaign;
    const startsAt = startOf(campaign.startsAt, now);
    const endsAt = new Date(startsAt.getTime() + days * DAY_MS);
    const kind = campaignKind(channels);
    await this.campaigns.add({ ...campaign, kind, status: 'active', startsAt, endsAt, agentActionId }, transaction);
    return {
      detail: `campaign ${ref} (${channels.join(', ')}) until ${endsAt.toISOString()}`,
      undo: { kind: 'campaign', ref },
    };
  }

  private async createPost(
    { ref, campaignRef, message, linkPath, scheduledAt, ...media }: IPostRequest,
    now: Date,
    agentActionId: number,
    transaction: ITransaction,
  ): Promise<IWritten> {
    this.publisher.assertConnected();
    const at = publishTime(scheduledAt, now);
    const isPlanned = at > now;
    const imageUrl = await this.media.find(media, transaction);
    const post: IMarketingPost = {
      ref,
      campaignRef,
      message,
      link: linkPath === null ? null : postLink(this.options.shopPublicUrl, linkPath, campaignRef ?? ref),
      imageUrl,
      status: 'publishing',
      scheduledAt: isPlanned ? at : null,
      publishedAt: null,
      externalId: null,
      agentActionId,
    };
    await this.posts.add(post, transaction);
    return {
      detail: isPlanned ? `post ${ref} scheduled for ${at.toISOString()}` : `post ${ref} published`,
      undo: { kind: 'post', ref },
      send: () => this.publisher.publish(post, imageUrl === null ? [] : [imageUrl]),
    };
  }

  private async createAd(
    { sku, assetId, texts, startsAt, ...request }: IAdRequest,
    now: Date,
    agentActionId: number,
    transaction: ITransaction,
  ): Promise<IWritten> {
    const { ref, platform } = request;
    this.delivery.assertConnected(platform);
    const mediaUrl = await this.media.find({ sku, assetId }, transaction);
    const ad = Ad.create({
      ...request,
      startsAt: startOf(startsAt, now),
      creative: { ...texts, mediaUrl },
      agentActionId,
    });
    await this.opener.open(ad, now, transaction);
    return {
      detail: `${platform} ad ${ref} created paused; ${ad.props.totalBudgetVnd} VND reserved`,
      undo: { kind: 'ad', ref },
      send: () => this.delivery.create(ad),
    };
  }

  private async activate(ref: string, now: Date, transaction: ITransaction): Promise<IWritten> {
    const ad = await this.lock(ref, transaction);
    if (!ad.activate(now)) return { detail: `ad ${ref} is already active`, undo: null };
    await this.ads.save(ad, transaction);
    return {
      detail: `ad ${ref} activated`,
      undo: { kind: 'activation', ref },
      send: () => this.delivery.start(ref),
    };
  }

  private async pause(ref: string, transaction: ITransaction): Promise<IWritten> {
    const ad = await this.lock(ref, transaction);
    const { status } = ad.props;
    if (!ad.pause()) return { detail: `ad ${ref} is ${status}; nothing to pause`, undo: null };
    await this.ads.save(ad, transaction);
    return { detail: `ad ${ref} paused`, undo: null, send: () => this.delivery.stop([ad]) };
  }

  private async changeBudget(
    { adRef, dailyBudgetVnd }: WriteOf<'change_budget'>,
    now: Date,
    agentActionId: number,
    transaction: ITransaction,
  ): Promise<IWritten> {
    const ad = await this.lock(adRef, transaction);
    const { dailyBudgetVnd: oldDailyVnd, totalBudgetVnd: oldTotalVnd } = ad.props;
    if (dailyBudgetVnd === oldDailyVnd)
      return { detail: `ad ${adRef} already has ${dailyBudgetVnd} VND a day`, undo: null };
    const differenceVnd = ad.budgetDifferenceVnd(dailyBudgetVnd, now);
    const detail = `ad ${adRef}: ${oldDailyVnd} -> ${dailyBudgetVnd} VND a day (${differenceVnd} VND until its end)`;
    if (differenceVnd < 0)
      return { detail, undo: null, send: () => this.budgets.lower(adRef, dailyBudgetVnd, now, agentActionId) };

    const before = { dailyBudgetVnd: oldDailyVnd, totalBudgetVnd: oldTotalVnd };
    await this.budgets.reserveRaise(ad, dailyBudgetVnd, differenceVnd, now, agentActionId, transaction);
    return {
      detail,
      undo: { kind: 'budget', ref: adRef, ...before, reservedVnd: differenceVnd },
      send: () => this.budgets.finishRaise(ad, before, differenceVnd),
    };
  }

  private async changeObjective(
    { adRef, objective }: WriteOf<'change_objective'>,
    transaction: ITransaction,
  ): Promise<IWritten> {
    const { objective: previous } = (await this.lock(adRef, transaction)).props;
    if (previous === objective) return { detail: `ad ${adRef} already optimises for ${objective}`, undo: null };
    return {
      detail: `ad ${adRef}: ${previous} -> ${objective}`,
      undo: { kind: 'objective', ref: adRef, objective: previous },
      send: () => this.delivery.switchObjective(adRef, objective),
    };
  }

  private async lock(ref: string, transaction: ITransaction): Promise<Ad> {
    const ad = await this.ads.lock(ref, transaction);
    if (!ad) throw new NotFoundError('The ad was not found.');
    return ad;
  }
}
