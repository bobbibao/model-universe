import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { INewSaleCampaign, ISaleCampaign, IWeeklySaleRule } from '../../../domain/sales/sale-campaign.policy.js';

export interface ISaleCampaignRepository {
  /** The newest first. */
  listLatest(limit: number): Promise<ISaleCampaign[]>;
  /** The one that started last comes first. */
  listRunning(now: Date): Promise<ISaleCampaign[]>;
  find(id: number): Promise<ISaleCampaign | null>;
  findByKey(key: string, transaction?: ITransaction): Promise<ISaleCampaign | null>;
  /** Nobody else changes it until the transaction ends. */
  lock(id: number, transaction: ITransaction): Promise<ISaleCampaign | null>;
  /** `null`, and nothing written, when there is a campaign with this key already. */
  add(campaign: INewSaleCampaign, transaction: ITransaction): Promise<ISaleCampaign | null>;
  revoke(id: number, now: Date, transaction: ITransaction): Promise<void>;
  /** With the admin who first saved it. */
  findWeeklyRule(): Promise<ISavedWeeklyRule | null>;
  /** Answers the id of the row that holds the rule. */
  saveWeeklyRule(rule: IWeeklySaleRule, staffUserId: number, transaction: ITransaction): Promise<number>;
}

export interface ISavedWeeklyRule {
  readonly rule: IWeeklySaleRule;
  readonly createdByUserId: number | null;
}

export const SALE_CAMPAIGN_REPOSITORY = Symbol('SALE_CAMPAIGN_REPOSITORY');
