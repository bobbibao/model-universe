import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { CampaignStatus, IMarketingCampaign } from '../../../domain/campaigns/marketing-campaign.js';

export interface ICampaignRepository {
  add(campaign: IMarketingCampaign, transaction: ITransaction): Promise<void>;
  listRefs(transaction: ITransaction): Promise<ReadonlySet<string>>;
  lock(ref: string, transaction: ITransaction): Promise<IMarketingCampaign | null>;
  setStatus(ref: string, status: CampaignStatus, transaction: ITransaction): Promise<void>;
  /** One whose post or ad was never created. */
  remove(ref: string, transaction: ITransaction): Promise<void>;
}

export const CAMPAIGN_REPOSITORY = Symbol('CAMPAIGN_REPOSITORY');
