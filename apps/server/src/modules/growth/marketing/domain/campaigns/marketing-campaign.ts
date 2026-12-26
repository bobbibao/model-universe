import type { CampaignKind, GrowthCapability } from '../shared/capability.js';

export type CampaignStatus = 'draft' | 'active' | 'paused' | 'ended' | 'reverted';
export type CampaignObjective = 'sales' | 'traffic' | 'awareness' | 'clearance';

/** What posts, ads and promotions belong to; links carry its reference, so that orders are counted for it. */
export interface IMarketingCampaign {
  /** `ag-…` of the agent, `adm-…` of an admin. */
  readonly ref: string;
  readonly name: string;
  readonly kind: CampaignKind;
  readonly channels: readonly GrowthCapability[];
  readonly objective: CampaignObjective;
  readonly status: CampaignStatus;
  readonly startsAt: Date;
  readonly endsAt: Date;
  /** For its ads together; 0 when it has none. */
  readonly budgetVnd: number;
  /** The conversation of the agent that planned it. */
  readonly threadId: string | null;
  /** The recorded action of the agent; `null` for an admin's campaign. */
  readonly agentActionId: number | null;
}

export const isCampaignClosed = (status: CampaignStatus): boolean => status === 'ended' || status === 'reverted';
