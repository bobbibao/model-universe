import { Query } from '@nestjs/cqrs';
import type { ISaleCampaign, IWeeklySaleRule } from '../../../../domain/sales/sale-campaign.policy.js';

export interface ISaleCampaignsView {
  readonly campaigns: readonly ISaleCampaign[];
  readonly weeklyRule: IWeeklySaleRule;
}

/** For admins: the latest 100 campaigns and the weekly rule. */
export class GetSaleCampaignsQuery extends Query<ISaleCampaignsView> {}
