import type {
  IBuybackEstimate,
  IInspectionComparison,
} from '#modules/partners/trade-in/domain/buybacks/buyback-price.policy.js';
import type {
  IExtensionQuote,
  IPawnEstimate,
  IPawnFlow,
  IPawnInterest,
  IPawnPolicy,
  IPawnStatement,
} from '#modules/partners/trade-in/domain/pawns/pawn-interest.policy.js';

// The rules of the live shop, which keeps its own copy until cutover: a change on one side only fails the tests here.
// Its files follow other compiler settings, so they are loaded without their types.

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

const load = async (file: string): Promise<unknown> => import(`../../../../web-ecommerce/src/shared/${file}.ts`);

export const buybackRules = (await load('buyback-pricing')) as IBuybackRules;
export const pawnRules = (await load('pawn-rules')) as IPawnRules;
export const salePrices = (await load('sale-pricing')) as ISalePrices;
export const prices = (await load('pricing')) as IPrices;
export const conditionTree = (await load('condition-tree')) as IConditionTree;
