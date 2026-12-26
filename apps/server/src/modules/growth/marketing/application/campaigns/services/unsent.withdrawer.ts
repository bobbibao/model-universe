import { Inject, Injectable } from '@nestjs/common';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { AD_REPOSITORY, type IAdRepository } from '../../ads/ports/ad.repository.interface.js';
import { BUDGET_LEDGER, type IBudgetLedger } from '../../ads/ports/budget.ledger.interface.js';
import { CAMPAIGN_REPOSITORY, type ICampaignRepository } from '../ports/campaign.repository.interface.js';
import { DRAFT_REPOSITORY, type IDraftRepository } from '../../drafts/ports/draft.repository.interface.js';
import { type IPostRepository, POST_REPOSITORY } from '../../posts/ports/post.repository.interface.js';

/** Takes back what was saved for a post or ad that no platform took, so that the same request can be sent again. */
@Injectable()
export class UnsentWithdrawer {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(AD_REPOSITORY) private readonly ads: IAdRepository,
    @Inject(POST_REPOSITORY) private readonly posts: IPostRepository,
    @Inject(CAMPAIGN_REPOSITORY) private readonly campaigns: ICampaignRepository,
    @Inject(DRAFT_REPOSITORY) private readonly drafts: IDraftRepository,
    @Inject(BUDGET_LEDGER) private readonly ledger: IBudgetLedger,
  ) {}

  withdrawAd(ref: string): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const ad = await this.ads.lock(ref, transaction);
      if (ad?.props.status !== 'creating') return;
      const { totalBudgetVnd: amountVnd, agentActionId, campaignRef } = ad.props;
      await this.ledger.release({ adRef: ref, amountVnd, agentActionId }, transaction);
      await this.ads.remove(ref, transaction);
      await this.reopenDraft(campaignRef, transaction);
    });
  }

  withdrawPost(ref: string): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const post = await this.posts.lock(ref, transaction);
      if (post?.status !== 'publishing') return;
      await this.posts.remove(ref, transaction);
      await this.reopenDraft(post.campaignRef, transaction);
    });
  }

  /** The campaign of a draft is made with its post or ad; the agent makes its own first, and keeps it. */
  private async reopenDraft(campaignRef: string | null, transaction: ITransaction): Promise<void> {
    if (campaignRef !== null && (await this.drafts.reopen(campaignRef, transaction)))
      await this.campaigns.remove(campaignRef, transaction);
  }
}
