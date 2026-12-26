import type { MarketObservationsDto } from '../../../../growth/market/index.js';
import type { AgentMarketingWrite, IMeasuredOutcome } from '../../../../growth/marketing/index.js';
import type { INotice } from '../../domain/actions/agent-request.js';
import type { IApprovalGrant } from '../../domain/approvals/approval-grant.js';
import type { ApprovalMode, WriteClass } from '../../domain/approvals/approval.policy.js';
import type { AgentCapability } from '../../domain/settings/capability.js';
import type { PromotionWrite } from '../../domain/actions/promotion.policy.js';
import type { ShopWrite } from '../../domain/actions/shop-write.js';
import type { AgentUndo } from './agent-undo.js';

/** Only data: nobody has to approve it, and it is not taken back. */
export type AgentReport =
  | { readonly kind: 'market'; readonly report: MarketObservationsDto }
  | { readonly kind: 'metrics'; readonly lookbackDays: number }
  | { readonly kind: 'outcome'; readonly outcome: IMeasuredOutcome }
  | { readonly kind: 'notice'; readonly notice: INotice };

/** What the agent asks for, by the part of the shop that does it. */
export type AgentOrder =
  | { readonly target: 'promotions'; readonly write: PromotionWrite }
  | { readonly target: 'shop'; readonly write: ShopWrite }
  | { readonly target: 'marketing'; readonly write: AgentMarketingWrite }
  | { readonly target: 'reports'; readonly report: AgentReport };

/** What was done, and who allowed it. */
export interface IAgentOutcome {
  readonly detail: string;
  readonly undo: AgentUndo | null;
  readonly writeClass: WriteClass;
  readonly approval: ApprovalMode;
  readonly capabilities: readonly AgentCapability[];
  readonly grant: IApprovalGrant | null;
  /** The admin who did it on the admin site, without the agent. */
  readonly adminId?: number | undefined;
}
