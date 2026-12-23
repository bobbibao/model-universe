// Prices of buyback in today's shop. S is the approved real selling price of the same product and condition; the shop
// keeps a margin of S and pays the customer the rest. Whole VND, rounded half up.

/** The rules requests were quoted with. A request keeps its rule, so a new rule never changes agreed terms. */
const MARGIN_RULE = 'buyback-margin-2026-10-26';
const CONDITION_RULE = 'buyback-condition-combination-2026-10-27';
/** Showed the margin as the price for one day; its requests are quoted again with the margin rule. */
const MISREAD_RULE = 'buyback-tiers-2026-10-26';
const B17_RULE = 'buyback-17';
const TIER_RULE = 'buyback-5.0';
const MARGIN_RULES: readonly string[] = [MARGIN_RULE, CONDITION_RULE, MISREAD_RULE];

const MIN_MARGIN_VND = 100_000;
const TOP_MARGIN_BASIS_POINTS = 1700;
/** The steps at 500,001 and 1,150,001 VND are the owner's choice. */
const MARGIN_TIERS = [
  { maxPriceVnd: 500_000, basisPoints: 3000 },
  { maxPriceVnd: 1_150_000, basisPoints: 2000 },
] as const;

const B17_PERCENT = 17;
const TIER_DEDUCTION_PER_ISSUE_VND = 50_000;
const TIERS = [
  { maxPriceVnd: 500_000, deductionVnd: 100_000 },
  { maxPriceVnd: 1_000_000, deductionVnd: 200_000 },
  { maxPriceVnd: 1_500_000, deductionVnd: 250_000 },
  { maxPriceVnd: 2_000_000, deductionVnd: 350_000 },
  { maxPriceVnd: 3_000_000, deductionVnd: 450_000 },
  { maxPriceVnd: 5_000_000, deductionVnd: 500_000 },
] as const;

export const ISSUE_TYPES = [
  'missing_box',
  'damaged_box',
  'broken_part',
  'cracked_part',
  'missing_accessory',
  'poor_assembly',
  'glue_mark',
  'loose_joint',
  'scratch_area',
  'missing_decal',
  'missing_detail',
  'other',
] as const;
export type IssueType = (typeof ISSUE_TYPES)[number];
/** One issue for the whole model, however often it is reported. */
const SINGLE_ISSUES: ReadonlySet<IssueType> = new Set<IssueType>(['missing_box', 'damaged_box', 'poor_assembly']);

export interface IIssue {
  readonly type: IssueType;
  readonly quantity: number;
  readonly description: string;
}
type Issues = readonly Pick<IIssue, 'type' | 'quantity'>[];

export type BuybackManualReview =
  | 'no_reference_price'
  | 'reference_not_approved'
  | 'price_too_low'
  | 'issues_declared'
  | 'above_tier_table'
  | 'zero_estimate'
  | 'serious_damage';

/** What the rule says about a unit. Stored with the request. */
export interface IBuybackEstimate {
  readonly ruleVersion: string;
  readonly referencePriceVnd: number | null;
  readonly baseDeductionVnd: number | null;
  readonly issueCount: number;
  readonly deductionPerIssueVnd: number;
  readonly issueDeductionVnd: number;
  /** `null`: an admin prices the unit, `manualReview` says why. */
  readonly estimateVnd: number | null;
  readonly manualReview: BuybackManualReview | null;
}

export interface IEstimateFacts {
  readonly isApproved?: boolean | undefined;
  readonly hasSeriousDamage?: boolean | undefined;
  /** S already belongs to this combination of conditions, so its issues are in the price. */
  readonly isConditionMatched?: boolean | undefined;
  /** The estimate the request was first quoted with. */
  readonly quoted?: Pick<IBuybackEstimate, 'baseDeductionVnd' | 'ruleVersion'> | null | undefined;
}

const shareVnd = (amountVnd: number, basisPoints: number): number =>
  Math.floor((amountVnd * basisPoints * 2 + 10_000) / 20_000);

const marginVnd = (sellingPriceVnd: number): number => {
  const tier = MARGIN_TIERS.find(({ maxPriceVnd }) => sellingPriceVnd <= maxPriceVnd);
  return Math.max(MIN_MARGIN_VND, shareVnd(sellingPriceVnd, tier?.basisPoints ?? TOP_MARGIN_BASIS_POINTS));
};

/** What the shop pays for a unit it sells for S: 2,075,000 VND for 2,500,000 VND. */
export const buybackPriceVnd = (sellingPriceVnd: number): number => sellingPriceVnd - marginVnd(sellingPriceVnd);

export const countIssues = (issues: Issues): number => {
  const byType = new Map<IssueType, number>();
  for (const { type, quantity } of issues) byType.set(type, (byType.get(type) ?? 0) + quantity);
  return [...byType].reduce(
    (count, [type, quantity]) => count + (SINGLE_ISSUES.has(type) ? Math.min(1, quantity) : quantity),
    0,
  );
};

const unpriced = (
  common: Omit<IBuybackEstimate, 'estimateVnd' | 'manualReview'>,
  manualReview: BuybackManualReview,
) => ({
  ...common,
  estimateVnd: null,
  manualReview,
});

const marginEstimate = (priceVnd: number | null, issues: Issues, facts: IEstimateFacts): IBuybackEstimate => {
  const issueCount = countIssues(issues);
  const common = {
    ruleVersion:
      facts.isConditionMatched || facts.quoted?.ruleVersion === CONDITION_RULE ? CONDITION_RULE : MARGIN_RULE,
    referencePriceVnd: priceVnd,
    baseDeductionVnd: null,
    issueCount,
    deductionPerIssueVnd: 0,
    issueDeductionVnd: 0,
  };
  if (priceVnd === null) return unpriced(common, 'no_reference_price');
  if (!facts.isApproved) return unpriced(common, 'reference_not_approved');
  if (facts.hasSeriousDamage) return unpriced(common, 'serious_damage');
  if (issueCount > 0 && !facts.isConditionMatched) return unpriced(common, 'issues_declared');
  if (buybackPriceVnd(priceVnd) <= 0) return unpriced(common, 'price_too_low');
  return { ...common, estimateVnd: buybackPriceVnd(priceVnd), manualReview: null };
};

/** 17% of S; an admin prices every issue. */
const b17Estimate = (priceVnd: number | null, issues: Issues, facts: IEstimateFacts): IBuybackEstimate => {
  const issueCount = countIssues(issues);
  const common = {
    ruleVersion: B17_RULE,
    referencePriceVnd: priceVnd,
    baseDeductionVnd: null,
    issueCount,
    deductionPerIssueVnd: 0,
    issueDeductionVnd: 0,
  };
  if (priceVnd === null) return unpriced(common, 'no_reference_price');
  if (!facts.isApproved) return unpriced(common, 'reference_not_approved');
  if (facts.hasSeriousDamage) return unpriced(common, 'serious_damage');
  if (issueCount > 0) return unpriced(common, 'issues_declared');
  return { ...common, estimateVnd: shareVnd(priceVnd, B17_PERCENT * 100), manualReview: null };
};

/** S minus the deduction of its tier minus 50,000 VND for each issue. */
const tierEstimate = (
  priceVnd: number | null,
  issues: Issues,
  { quoted, hasSeriousDamage }: IEstimateFacts,
): IBuybackEstimate => {
  const issueCount = countIssues(issues);
  const issueDeductionVnd = issueCount * TIER_DEDUCTION_PER_ISSUE_VND;
  const quotedDeductionVnd = quoted?.baseDeductionVnd ?? null;
  const tierDeductionVnd =
    priceVnd === null ? null : (TIERS.find(({ maxPriceVnd }) => priceVnd <= maxPriceVnd)?.deductionVnd ?? null);
  const baseDeductionVnd = priceVnd === null ? null : (quotedDeductionVnd ?? tierDeductionVnd);
  const common = {
    ruleVersion: quotedDeductionVnd === null ? TIER_RULE : (quoted?.ruleVersion ?? TIER_RULE),
    referencePriceVnd: priceVnd,
    baseDeductionVnd,
    issueCount,
    deductionPerIssueVnd: TIER_DEDUCTION_PER_ISSUE_VND,
    issueDeductionVnd,
  };
  if (priceVnd === null) return unpriced(common, 'no_reference_price');
  if (baseDeductionVnd === null) return unpriced(common, 'above_tier_table');
  const estimateVnd = Math.max(0, priceVnd - baseDeductionVnd - issueDeductionVnd);
  if (hasSeriousDamage) return { ...common, estimateVnd, manualReview: 'serious_damage' };
  if (estimateVnd === 0) return unpriced(common, 'zero_estimate');
  return { ...common, estimateVnd, manualReview: null };
};

export const estimateBuyback = (
  sellingPriceVnd: number | null,
  issues: Issues,
  facts: IEstimateFacts = {},
): IBuybackEstimate => {
  const priceVnd = sellingPriceVnd !== null && sellingPriceVnd > 0 ? sellingPriceVnd : null;
  const rule = facts.quoted?.ruleVersion;
  if (rule === B17_RULE) return b17Estimate(priceVnd, issues, facts);
  if (rule && !MARGIN_RULES.includes(rule)) return tierEstimate(priceVnd, issues, facts);
  return marginEstimate(priceVnd, issues, facts);
};

/** What the inspection found, against what the customer declared. */
export interface IInspectionComparison {
  readonly declaredIssueCount: number;
  readonly inspectedIssueCount: number;
  readonly newIssueCount: number;
  /** Declared, but not there. */
  readonly resolvedIssueCount: number;
  readonly initialDeductionVnd: number;
  readonly finalDeductionVnd: number;
  /** Positive: the final price is lower than the estimate. */
  readonly deductionDifferenceVnd: number;
}

export const compareInspection = (
  declared: Issues,
  inspected: Issues,
  deductionPerIssueVnd: number,
): IInspectionComparison => {
  const countOf = (issues: Issues, type: IssueType) => countIssues(issues.filter((issue) => issue.type === type));
  const changes = ISSUE_TYPES.map((type) => countOf(inspected, type) - countOf(declared, type));
  const declaredIssueCount = countIssues(declared);
  const inspectedIssueCount = countIssues(inspected);
  return {
    declaredIssueCount,
    inspectedIssueCount,
    newIssueCount: changes.reduce((sum, change) => sum + Math.max(0, change), 0),
    resolvedIssueCount: changes.reduce((sum, change) => sum + Math.max(0, -change), 0),
    initialDeductionVnd: declaredIssueCount * deductionPerIssueVnd,
    finalDeductionVnd: inspectedIssueCount * deductionPerIssueVnd,
    deductionDifferenceVnd: (inspectedIssueCount - declaredIssueCount) * deductionPerIssueVnd,
  };
};
