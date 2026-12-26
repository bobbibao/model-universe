import type { PeriodSummary } from '#modules/operations/reporting/reports/business-report.js';
import type {
  IBuybackEstimate,
  IInspectionComparison,
} from '#modules/partners/trade-in/domain/buyback-price.policy.js';
import type {
  IExtensionQuote,
  IPawnEstimate,
  IPawnFlow,
  IPawnInterest,
  IPawnPolicy,
  IPawnStatement,
} from '#modules/partners/trade-in/domain/pawn-interest.policy.js';

// The rules of today's shop, which keeps its own copy until the cutover: a change on one side only fails the tests in this
// folder. Delete the folder together with apps/web-ecommerce; the tests of each module keep examples of the same rules.
// The files follow other compiler settings, so they are loaded without their types.

type Issues = readonly { readonly type: string; readonly quantity: number }[];

interface IBuybackRules {
  estimateBuyback(
    sellingPriceVnd: number | null,
    issues: Issues,
    options: {
      readonly approved: boolean;
      readonly seriousDamage: boolean;
      readonly conditionMatched: boolean;
      readonly quoted: Pick<IBuybackEstimate, 'baseDeductionVnd' | 'ruleVersion'> | null;
    },
  ): IBuybackEstimate;
  compareInspection(declared: Issues, inspected: Issues, deductionPerIssueVnd: number): IInspectionComparison;
}

interface IPawnRules {
  estimatePawn(sellingPriceVnd: number | null, options: { readonly approved: boolean }): IPawnEstimate;
  simulatePawnOwed(principalVnd: number, days: number): number;
  pawnInterest(principalVnd: number, policy: IPawnPolicy, from: Date, to: Date): IPawnInterest;
  pawnCashFlowEstimate(
    principalVnd: number,
    policy: IPawnPolicy,
    from: Date,
    at: Date,
    flows: readonly IPawnFlow[],
    stoppedAt?: Date,
  ): IPawnStatement & { readonly collectedVnd: number };
  pawnExtensionQuote(
    principalVnd: number,
    appraisalVnd: number,
    policy: IPawnPolicy,
    from: Date,
    dueAt: Date,
    proposedDueAt: Date,
    flows: readonly IPawnFlow[],
  ): IExtensionQuote;
}

interface ISalePrices {
  catalogPricing(sellingPriceVnd: number): {
    readonly referenceMemberVnd: number;
    readonly listPriceVnd: number;
    readonly buybackPriceVnd: number;
  };
}

interface IPrices {
  memberPrice(listPriceVnd: number): number;
}

interface IConditionTree {
  normalizeSelection(chosen: readonly number[], nodes: readonly object[], itemType: string): number[];
  conditionPath(id: number, nodes: readonly object[]): string;
}

interface IPromotions {
  readonly checkinReward: (day: number) => { day: number; points: number; freeship: boolean };
  readonly wheelPrize: (roll: number) => { index: number; label: string; prize: object };
  readonly MISSIONS: Readonly<Record<string, { points: number }>>;
}

export interface ITodaysReport {
  readonly previousFrom: string;
  readonly previousTo: string;
  readonly granularity: string;
  readonly current: PeriodSummary;
  readonly previous: PeriodSummary;
  readonly series: readonly object[];
}

interface ITodaysCustomer {
  readonly orders: number;
  readonly firstOrderAt: string | null;
  readonly lastOrderAt: string | null;
  readonly lastSeenAt: string | null;
}

interface IAnalytics {
  readonly bucketKeys: (from: string, to: string, granularity: string) => string[];
  readonly granularityOf: (days: number) => string;
  readonly customerSegment: (customer: ITodaysCustomer, start: Date, end: Date) => string;
}

const load = async (file: string): Promise<unknown> => import(`../../../web-ecommerce/src/shared/${file}.ts`);

export const buybackRules = (await load('buyback-pricing')) as IBuybackRules;
export const pawnRules = (await load('pawn-rules')) as IPawnRules;
export const salePrices = (await load('sale-pricing')) as ISalePrices;
export const prices = (await load('pricing')) as IPrices;
export const conditionTree = (await load('condition-tree')) as IConditionTree;
export const promotions = (await load('promotions')) as IPromotions;
export const { LOYALTY_REWARDS } = (await load('loyalty-rules')) as { readonly LOYALTY_REWARDS: readonly object[] };
export const analytics = (await load('analytics')) as IAnalytics;
export const { buildFinanceReport } = (await load('finance')) as {
  readonly buildFinanceReport: (facts: object, from: string, to: string) => ITodaysReport;
};
export const { slugify } = (await load('slug')) as { readonly slugify: (name: string) => string };
