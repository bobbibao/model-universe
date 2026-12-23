import { Decimal } from 'decimal.js';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';

// Money of pawn in today's shop: compound interest of 0.3% a day by the time that passed, on what is still owed, and
// never more than the principal in total. Whole VND, rounded half up.

export const DAY_MS = 24 * 60 * 60 * 1000;
const RATES = [0, 3, 30] as const;
const COMPOUND_RULE = 'compound_0_3_v2';
const DAILY_FACTOR = '1.003';
/** From this day on, the interest has reached the principal. */
const CAPPED_AFTER_DAYS = 232;

/** The interest rules the owner approved; a contract keeps those it was signed with. */
export interface IPawnPolicy {
  /** Contracts signed before this rule have simple interest and no such field. */
  readonly calculation?: typeof COMPOUND_RULE;
  readonly cashFlowClock?: 'elapsed_24h_periods';
  readonly legalMode?: 'simulation' | 'approved';
  readonly approvalType?: 'owner_operational' | 'owner_rate_0_3';
  readonly legalReference?: string;
  readonly legalApprovedBy?: number;
  readonly dailyRateBasisPoints: (typeof RATES)[number];
  readonly dayCount: 'started_days' | 'completed_days';
  readonly rounding: 'ceil' | 'floor' | 'nearest';
  readonly graceDays: number;
  readonly interestStopEvent: 'verified_repayment' | 'asset_handback';
}

const isOneOf = (value: unknown, allowed: readonly unknown[]): boolean => allowed.includes(value);

const isPawnPolicy = (settings: object): settings is IPawnPolicy => {
  const { dailyRateBasisPoints, dayCount, rounding, graceDays, interestStopEvent } = settings as Partial<IPawnPolicy>;
  return (
    isOneOf(dailyRateBasisPoints, RATES) &&
    isOneOf(dayCount, ['started_days', 'completed_days']) &&
    isOneOf(rounding, ['ceil', 'floor', 'nearest']) &&
    Number.isInteger(graceDays) &&
    Number(graceDays) >= 0 &&
    Number(graceDays) <= 365 &&
    isOneOf(interestStopEvent, ['verified_repayment', 'asset_handback'])
  );
};

/** For a new contract: only the compound rule. */
export const parsePawnPolicy = (settings: Readonly<Record<string, unknown>> | undefined): IPawnPolicy => {
  if (!settings || !isPawnPolicy(settings) || settings.calculation !== COMPOUND_RULE)
    throw new ConflictError('The owner must approve the pawn policy first.', { reason: 'POLICY_APPROVAL_REQUIRED' });
  return settings;
};

export const isCompound = ({ calculation }: IPawnPolicy): boolean => calculation === COMPOUND_RULE;

/** The shop lends 50% to 80% of what an admin appraised. */
export const assertPrincipal = (appraisalVnd: number, principalVnd: number): void => {
  if (principalVnd * 100 < appraisalVnd * 50 || principalVnd * 100 > appraisalVnd * 80)
    throw new InvalidRequestError('The principal must be between 50% and 80% of the inspected appraisal.');
};

/** C50: what the shop expects to lend on a unit it sells for S. 250,001 VND for 500,001 VND. */
export const pawnAmountVnd = (sellingPriceVnd: number): number => Math.floor((sellingPriceVnd + 1) / 2);

/** What is owed after whole days without a payment. */
export const owedAfterDaysVnd = (principalVnd: number, days: number): number => {
  if (days >= CAPPED_AFTER_DAYS) return principalVnd * 2;
  // Exact: P × (10,030 / 10,000)^days, rounded once at the end.
  const denominator = 10_000n ** BigInt(days);
  const owed = (BigInt(principalVnd) * 10_030n ** BigInt(days) * 2n + denominator) / (denominator * 2n);
  return Math.min(principalVnd * 2, Number(owed));
};

export interface IPawnInterest {
  readonly days: number;
  readonly interestVnd: number;
  /** The interest reached the principal and stops. */
  readonly capped: boolean;
}

/** Interest on the whole principal by whole days, as if nothing had been paid. */
export const interestByDays = (principalVnd: number, policy: IPawnPolicy, from: Date, to: Date): IPawnInterest => {
  const elapsed = Math.max(0, to.getTime() - from.getTime()) / DAY_MS;
  const days = policy.dayCount === 'started_days' ? Math.ceil(elapsed) : Math.floor(elapsed);
  if (policy.dailyRateBasisPoints === 0) return { days, interestVnd: 0, capped: false };
  if (isCompound(policy)) {
    const interestVnd = owedAfterDaysVnd(principalVnd, days) - principalVnd;
    return { days, interestVnd, capped: interestVnd >= principalVnd };
  }
  const numerator = BigInt(principalVnd) * BigInt(policy.dailyRateBasisPoints) * BigInt(days);
  const added = { ceil: 9_999n, nearest: 5_000n, floor: 0n }[policy.rounding];
  const interest = (numerator + added) / 10_000n;
  const isCapped = interest >= BigInt(principalVnd);
  return { days, interestVnd: isCapped ? principalVnd : Number(interest), capped: isCapped };
};

export type PawnFlowKind =
  | 'disbursement'
  | 'redemption'
  | 'extension_credit'
  | 'credit_refund'
  | 'disposal_receipt'
  | 'disposal_reversal'
  | 'disposal_surplus';

/** Money that moved for a contract. */
export interface IPawnFlow {
  readonly kind: PawnFlowKind;
  readonly amountVnd: number;
  readonly principalVnd: number;
  readonly interestVnd: number;
  readonly creditAppliedVnd: number;
  /** Which sale or repayment a flow of the disposal belongs to; a reversal takes back only its own. */
  readonly sourceKey?: string;
  readonly createdAt: Date;
}

/** What a contract owes at a moment. The names are those of today's API. */
export interface IPawnStatement {
  readonly days: number;
  /** All interest since the money was paid out. */
  readonly interestVnd: number;
  readonly interestOutstandingVnd: number;
  readonly principalOutstandingVnd: number;
  /** Prepaid interest of extensions that no interest used yet. */
  readonly availableCreditVnd: number;
  readonly creditAppliedVnd: number;
  readonly surplusCreditVnd: number;
  readonly remainingVnd: number;
  /** Without the prepaid interest. */
  readonly grossRemainingVnd: number;
  readonly capped: boolean;
  readonly collectedVnd: number;
  readonly disposalPrincipalAppliedVnd: number;
  readonly disposalInterestAppliedVnd: number;
  /** Negative: more was refunded to the buyer than the sale had paid off. */
  readonly disposalSurplusVnd: number;
}

interface IDisposalSource {
  principal: number;
  interest: number;
  surplus: number;
}

const Money = Decimal.clone({ precision: 48, rounding: Decimal.ROUND_HALF_UP });
const wholeVnd = (amount: Decimal): number => amount.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
/** Takes what it can from `available` and answers how much. */
const share = (available: number, wanted: number): number => Math.min(Math.max(0, available), wanted);

/** Replays the money of one contract in order of time. */
class PawnAccount {
  private outstanding: number;
  private interest = new Money(0);
  private gross = new Money(0);
  private credit = 0;
  private collected = 0;
  private disposalPrincipal = 0;
  private disposalInterest = 0;
  private disposalSurplus = 0;
  private last: number;
  private readonly sources = new Map<string, IDisposalSource>();

  constructor(
    private readonly principal: number,
    private readonly policy: IPawnPolicy,
    private readonly start: number,
    private readonly end: number,
  ) {
    this.outstanding = principal;
    this.last = start;
  }

  apply(flow: IPawnFlow): void {
    switch (flow.kind) {
      case 'disbursement':
        return;
      case 'extension_credit':
        this.credit += flow.amountVnd;
        return;
      case 'credit_refund':
        this.credit -= flow.amountVnd;
        return;
      case 'redemption':
        this.settle(flow.createdAt);
        this.outstanding = Math.max(0, this.outstanding - flow.principalVnd);
        this.interest = Money.max(0, this.interest.minus(flow.interestVnd));
        this.credit -= flow.creditAppliedVnd;
        this.collected += flow.amountVnd;
        return;
      case 'disposal_receipt':
        this.settle(flow.createdAt);
        this.receiveSale(this.sourceOf(flow), flow.amountVnd);
        return;
      case 'disposal_reversal':
        this.settle(flow.createdAt);
        this.reverseSale(this.sourceOf(flow), flow.amountVnd);
        return;
      case 'disposal_surplus':
        this.settle(flow.createdAt);
        this.paySurplus(flow.amountVnd);
    }
  }

  statement(): IPawnStatement {
    this.accrue(this.end);
    const interestOutstandingVnd = wholeVnd(this.interest);
    const interestVnd = Math.min(this.principal, wholeVnd(this.gross));
    const creditAppliedVnd = share(this.credit, interestOutstandingVnd);
    const grossRemainingVnd = this.outstanding + interestOutstandingVnd;
    return {
      days: Math.floor((this.end - this.start) / DAY_MS),
      interestVnd,
      interestOutstandingVnd,
      principalOutstandingVnd: this.outstanding,
      availableCreditVnd: Math.max(0, this.credit),
      creditAppliedVnd,
      surplusCreditVnd: Math.max(0, this.credit - interestOutstandingVnd),
      remainingVnd: grossRemainingVnd - creditAppliedVnd,
      grossRemainingVnd,
      capped: interestVnd >= this.principal,
      collectedVnd: this.collected,
      disposalPrincipalAppliedVnd: this.disposalPrincipal,
      disposalInterestAppliedVnd: this.disposalInterest,
      disposalSurplusVnd: this.disposalSurplus,
    };
  }

  private accrue(until: number): void {
    const to = Math.max(this.last, Math.min(until, this.end));
    const debt = this.interest.plus(this.outstanding);
    if (this.policy.dailyRateBasisPoints !== 0 && to > this.last && debt.gt(0) && this.gross.lt(this.principal)) {
      const days = new Money(to - this.last).div(DAY_MS);
      const added = Money.min(
        new Money(this.principal).minus(this.gross),
        debt.times(new Money(DAILY_FACTOR).pow(days).minus(1)),
      );
      this.gross = this.gross.plus(added);
      this.interest = this.interest.plus(added);
    }
    this.last = to;
  }

  /** A payment settles whole VND. The rounding counts as interest, so the cap holds for the sum of what was posted. */
  private settle(at: Date): void {
    this.accrue(at.getTime());
    const settled = new Money(wholeVnd(this.interest));
    this.gross = Money.min(this.principal, Money.max(0, this.gross.plus(settled.minus(this.interest))));
    this.interest = settled;
  }

  private sourceOf({ sourceKey = 'disposal' }: IPawnFlow): IDisposalSource {
    const source = this.sources.get(sourceKey) ?? { principal: 0, interest: 0, surplus: 0 };
    this.sources.set(sourceKey, source);
    return source;
  }

  /** Principal first, then interest (prepaid interest before the proceeds), the rest is the customer's. */
  private receiveSale(source: IDisposalSource, amountVnd: number): void {
    const principal = Math.min(this.outstanding, amountVnd);
    this.outstanding -= principal;
    this.disposalPrincipal += principal;
    source.principal += principal;
    const prepaid = share(this.credit, this.interest.toNumber());
    this.credit -= prepaid;
    this.interest = this.interest.minus(prepaid);
    const interest = Math.min(this.interest.toNumber(), amountVnd - principal);
    this.interest = this.interest.minus(interest);
    this.disposalInterest += interest + prepaid;
    source.interest += interest;
    const surplus = amountVnd - principal - interest;
    this.disposalSurplus += surplus;
    source.surplus += surplus;
  }

  /** The buyer got money back: undo what this sale paid, in the opposite order. */
  private reverseSale(source: IDisposalSource, amountVnd: number): void {
    let left = amountVnd;
    const surplus = share(source.surplus, left);
    source.surplus -= surplus;
    left -= surplus;
    const interest = Math.min(source.interest, left);
    source.interest -= interest;
    this.interest = this.interest.plus(interest);
    this.disposalInterest -= interest;
    left -= interest;
    const principal = Math.min(source.principal, left);
    source.principal -= principal;
    this.outstanding += principal;
    this.disposalPrincipal -= principal;
    left -= principal;
    this.disposalSurplus -= surplus + left;
  }

  private paySurplus(amountVnd: number): void {
    const cash = share(this.disposalSurplus, amountVnd);
    let left = cash;
    for (const source of this.sources.values()) {
      const used = Math.min(source.surplus, left);
      source.surplus -= used;
      left -= used;
    }
    const prepaid = share(this.credit, amountVnd - cash);
    this.credit -= prepaid;
    this.disposalSurplus -= amountVnd - prepaid;
  }
}

/** `stoppedAt`: when the interest ended, such as the day everything was paid. */
export const pawnStatement = (
  principalVnd: number,
  policy: IPawnPolicy,
  disbursedAt: Date,
  at: Date,
  flows: readonly IPawnFlow[],
  stoppedAt?: Date | null,
): IPawnStatement => {
  const start = disbursedAt.getTime();
  const end = Math.max(start, Math.min(at.getTime(), stoppedAt?.getTime() ?? at.getTime()));
  const account = new PawnAccount(principalVnd, policy, start, end);
  const known = flows.filter(({ createdAt }) => createdAt.getTime() >= start && createdAt.getTime() <= at.getTime());
  for (const flow of known.toSorted((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) account.apply(flow);
  return account.statement();
};

/** What another due date costs. */
export interface IExtensionQuote {
  /** The interest of the added days, paid before the extension. */
  readonly creditDueVnd: number;
  readonly projectedInterestVnd: number;
  readonly principalOutstandingVnd: number;
  readonly projectedDebtVnd: number;
  /** 80% of the appraisal: the shop never lends more. */
  readonly ceilingVnd: number;
  readonly eligible: boolean;
}

export const quoteExtension = (
  terms: { readonly principalVnd: number; readonly appraisalVnd: number; readonly policy: IPawnPolicy },
  dates: { readonly disbursedAt: Date; readonly dueAt: Date; readonly proposedDueAt: Date },
  flows: readonly IPawnFlow[],
): IExtensionQuote => {
  const statementAt = (at: Date) => pawnStatement(terms.principalVnd, terms.policy, dates.disbursedAt, at, flows);
  const before = statementAt(dates.dueAt);
  const after = statementAt(dates.proposedDueAt);
  const ceilingVnd = Math.floor((terms.appraisalVnd * 8) / 10);
  return {
    creditDueVnd: Math.max(0, after.interestVnd - before.interestVnd),
    projectedInterestVnd: after.interestOutstandingVnd,
    principalOutstandingVnd: after.principalOutstandingVnd,
    projectedDebtVnd: after.grossRemainingVnd,
    ceilingVnd,
    eligible: after.grossRemainingVnd <= ceilingVnd,
  };
};

export type PawnManualReview = 'no_reference_price' | 'reference_not_approved';

/** What the shop expects to lend, for an admin to confirm. Stored with the request. */
export interface IPawnEstimate {
  readonly ruleVersion: string;
  readonly referencePriceVnd: number | null;
  /** `null`: an admin appraises the unit, `manualReview` says why. */
  readonly amountVnd: number | null;
  readonly manualReview: PawnManualReview | null;
  readonly legalReviewRequired: true;
}

export const estimatePawn = (sellingPriceVnd: number | null, isApproved: boolean): IPawnEstimate => {
  const referencePriceVnd = sellingPriceVnd !== null && sellingPriceVnd > 0 ? sellingPriceVnd : null;
  const common = { ruleVersion: 'pawn-c50-2026-10-26', referencePriceVnd, legalReviewRequired: true } as const;
  if (referencePriceVnd === null) return { ...common, amountVnd: null, manualReview: 'no_reference_price' };
  if (!isApproved) return { ...common, amountVnd: null, manualReview: 'reference_not_approved' };
  return { ...common, amountVnd: pawnAmountVnd(referencePriceVnd), manualReview: null };
};
