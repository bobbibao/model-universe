import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import {
  compareInspection,
  estimateBuyback,
  type IBuybackEstimate,
  type IInspectionComparison,
  type IIssue,
} from './buyback-price.policy.js';
import { memberPriceVnd } from './catalog-price.policy.js';
import type { ConditionCaseStatus, IConditionCase, ItemType } from './condition-case.policy.js';
import type { ITradeInAsset } from './trade-in-asset.js';

export const BUYBACK_STATUSES = [
  'submitted',
  'need_more_evidence',
  'quoted',
  'awaiting_item',
  'inspecting',
  'awaiting_acceptance',
  'reinspection_requested',
  'awaiting_payout',
  'completed',
  'returning',
  'cancelled',
] as const;
export type BuybackStatus = (typeof BUYBACK_STATUSES)[number];

export interface IOffer {
  readonly amountVnd: number;
  readonly details: string;
  /** `manual`: an admin chose another amount than the rule. */
  readonly basis: 'formula' | 'manual';
}

/** The customer hands in a unit and takes a product of the shop. D = price of the product - price of the unit. */
export interface ITradeQuote {
  readonly revision: number;
  readonly productId: number;
  readonly itemPriceVnd: number;
  readonly buybackVnd: number | null;
  /** D: positive, the customer pays it; negative, the shop does once an admin approved it. */
  readonly differenceVnd: number | null;
  readonly status: 'incomplete' | 'ready' | 'accepted' | 'settled';
  readonly refundApprovedByUserId: number | null;
}

/** A product of the shop the customer may take in a trade. */
export interface ITradeItem {
  readonly id: number;
  readonly listPriceVnd: number;
}

export interface IReturnTerms {
  readonly details: string;
  readonly accepted: boolean;
  readonly tracking: string | null;
}

/** What identifies a submission; the same key with other content is refused. */
export interface IBuybackKey {
  readonly userId: number;
  /** The same key is the same request, for ever. */
  readonly requestKey: string;
  readonly requestDigest: string;
}

export interface IBuybackSubmission extends IBuybackKey {
  readonly asset: ITradeInAsset;
  readonly declaredIssues: readonly IIssue[];
  readonly estimate: IBuybackEstimate;
  readonly conditionCase: IConditionCase | null;
  readonly conditionCaseStatus: ConditionCaseStatus;
  readonly referenceProductId: number | null;
  readonly referenceCondition: ItemType;
}

export interface IBuybackProps extends Omit<IBuybackSubmission, 'estimate' | 'conditionCaseStatus'> {
  readonly id: number;
  readonly status: BuybackStatus;
  readonly version: number;
  readonly conditionCaseStatus: ConditionCaseStatus | null;
  readonly conditionCaseReviewNote: string | null;
  readonly estimate: IBuybackEstimate | null;
  readonly inspectedIssues: readonly IIssue[] | null;
  readonly comparison: IInspectionComparison | null;
  readonly evidenceRequest: string | null;
  readonly reviewRequest: string | null;
  readonly preliminaryOffer: IOffer | null;
  readonly finalOffer: IOffer | null;
  readonly inboundReference: string | null;
  readonly inspection: string | null;
  readonly policyVersion: number | null;
  readonly ownershipTransferredAt: Date | null;
  /** The product the unit was taken into stock as. */
  readonly productId: number | null;
  readonly returnTerms: IReturnTerms | null;
  readonly tradeProductId: number | null;
  readonly tradeQuote: ITradeQuote | null;
  readonly createdAt: Date;
}

export interface IFinalOffer {
  /** `null`: the amount of the rule. */
  readonly amountVnd: number | null;
  readonly details: string;
  readonly inspectedIssues: readonly IIssue[];
  readonly hasSeriousDamage: boolean;
  /** An admin confirmed that the real unit is the approved combination of conditions. */
  readonly isConditionConfirmed: boolean;
  /** S of the product was approved since the first quote, at the same amount. */
  readonly isPriceApprovedNow: boolean;
  /** The product of a trade as it is now. */
  readonly tradeItem: ITradeItem | null;
}

/** Who owes the settlement and how much; 0 for an even trade. */
export interface ISettlement {
  readonly amountVnd: number;
  readonly direction: 'shop_pays' | 'customer_pays';
}

export type ICaseDecision =
  | { readonly result: 'resolved'; readonly conditionCase: IConditionCase; readonly note: string }
  | { readonly result: 'needs_evidence' | 'rejected'; readonly note: string };

type Details = Readonly<Record<string, unknown>>;

const BEFORE_QUOTE: readonly BuybackStatus[] = ['submitted', 'need_more_evidence'];
const BEFORE_DELIVERY: readonly BuybackStatus[] = ['submitted', 'quoted', 'need_more_evidence'];
const INSPECTED: readonly BuybackStatus[] = ['inspecting', 'awaiting_acceptance', 'reinspection_requested'];
const BEFORE_FINAL_OFFER: readonly BuybackStatus[] = [
  'submitted',
  'need_more_evidence',
  'quoted',
  'awaiting_item',
  'inspecting',
  'reinspection_requested',
];

const unavailable = (message: string) => new ConflictError(message, { reason: 'BUYBACK_STATE_CHANGED' });

/** The transfers of a request name it like this on the bank statement. */
export const buybackCode = (id: number): string => `TM${id}`;

export const firstTradeQuote = (item: ITradeItem): ITradeQuote => ({
  revision: 1,
  productId: item.id,
  itemPriceVnd: memberPriceVnd(item.listPriceVnd),
  buybackVnd: null,
  differenceVnd: null,
  status: 'incomplete',
  refundApprovedByUserId: null,
});

const isDescribed = (conditionCase: IConditionCase | null): conditionCase is IConditionCase =>
  conditionCase !== null && (conditionCase.conditionNodeIds.length > 0 || conditionCase.otherCondition !== '');

/** A unit a customer sells to the shop, or trades for a product. Every method is one step, and answers its history. */
export class Buyback {
  private constructor(private current: IBuybackProps) {}

  static submit(
    id: number,
    submission: IBuybackSubmission,
    {
      missingEvidence,
      tradeItem,
    }: { readonly missingEvidence: readonly string[]; readonly tradeItem: ITradeItem | null },
    now: Date,
  ): Buyback {
    const isIncomplete = missingEvidence.length > 0;
    return new Buyback({
      ...submission,
      id,
      status: isIncomplete ? 'need_more_evidence' : 'submitted',
      version: 0,
      conditionCaseReviewNote: null,
      inspectedIssues: null,
      comparison: null,
      evidenceRequest: isIncomplete ? missingEvidence.join('\n') : null,
      reviewRequest: null,
      preliminaryOffer: null,
      finalOffer: null,
      inboundReference: null,
      inspection: null,
      policyVersion: null,
      ownershipTransferredAt: null,
      productId: null,
      returnTerms: null,
      tradeProductId: tradeItem?.id ?? null,
      tradeQuote: tradeItem && firstTradeQuote(tradeItem),
      createdAt: now,
    });
  }

  /** For repositories only. */
  static restore(props: IBuybackProps): Buyback {
    return new Buyback(props);
  }

  get props(): IBuybackProps {
    return this.current;
  }

  /** What the rule offers; `null` when an admin has to price the unit. */
  get formulaVnd(): number | null {
    const { estimate } = this.current;
    return estimate?.manualReview === null ? estimate.estimateVnd : null;
  }

  /** What the customer owes the shop after they accepted a trade. */
  get owedByCustomerVnd(): number {
    const { status, tradeQuote } = this.current;
    const isOwed = status === 'awaiting_payout' && tradeQuote?.status === 'accepted';
    return isOwed ? Math.max(0, tradeQuote.differenceVnd ?? 0) : 0;
  }

  assertSameRequest({ requestDigest }: IBuybackKey): void {
    if (this.current.requestDigest !== requestDigest)
      throw new ConflictError('This key was used for another unit or other evidence.');
  }

  assertVersion(expectedVersion: number): void {
    if (this.current.version !== expectedVersion) throw unavailable('The request changed. Review its latest terms.');
  }

  requestEvidence(evidenceRequest: string): Details {
    this.assertIn(BEFORE_QUOTE, 'More evidence can be asked for only before the first quote.');
    this.change({ status: 'need_more_evidence', evidenceRequest });
    return { evidenceRequest };
  }

  addEvidence(evidenceIds: readonly number[], note: string | undefined): Details {
    const { status, conditionCaseStatus, inspection, conditionCase } = this.current;
    if (status !== 'need_more_evidence' && conditionCaseStatus !== 'needs_evidence')
      throw unavailable('The shop has not asked for more evidence.');
    this.change({
      status: inspection ? 'inspecting' : 'submitted',
      ...(conditionCase && { conditionCaseStatus: 'pending' }),
    });
    return { evidenceIds, ...(note && { note }) };
  }

  offerPreliminary(amountVnd: number | null, details: string): Details {
    this.assertCaseResolved();
    this.assertIn(BEFORE_DELIVERY, 'A first offer is possible only before the unit is sent.');
    const offer = this.offerOf(this.formulaVnd, amountVnd, details);
    this.change({ preliminaryOffer: offer, status: 'quoted', evidenceRequest: null });
    return { offer };
  }

  sendItem(inboundReference: string, policyVersion: number): Details {
    this.assertIn(['quoted'], 'Review the first offer before sending the unit.');
    this.change({ status: 'awaiting_item', inboundReference, policyVersion });
    return { inboundReference, inboundCod: false, policyVersion };
  }

  receive(inspection: string): Details {
    this.assertIn(['awaiting_item'], 'Only a unit on its way can be received.');
    this.change({ status: 'inspecting', inspection });
    return { inspection };
  }

  assertInspected(): void {
    this.assertCaseResolved();
    this.assertIn(INSPECTED, 'Inspect the real unit before the final offer.');
    if (!this.current.inspection) throw unavailable('Inspect the real unit before the final offer.');
  }

  offerFinal(input: IFinalOffer): Details & { readonly offer: IOffer; readonly comparison: IInspectionComparison } {
    this.assertInspected();
    const { conditionCase, conditionCaseStatus, declaredIssues, estimate, tradeQuote } = this.current;
    if (isDescribed(conditionCase) && !input.isConditionConfirmed)
      throw new InvalidRequestError('Confirm that the inspected unit is the approved combination of conditions.');
    const { inspectedIssues } = input;
    const comparison = compareInspection(declaredIssues, inspectedIssues, estimate?.deductionPerIssueVnd ?? 0);
    const isQuotedPriceApproved = estimate !== null && estimate.manualReview !== 'reference_not_approved';
    const { manualReview, estimateVnd } = estimateBuyback(
      conditionCase?.salePriceVnd ?? estimate?.referencePriceVnd ?? null,
      inspectedIssues,
      {
        hasSeriousDamage: input.hasSeriousDamage,
        isApproved: isQuotedPriceApproved || input.isPriceApprovedNow,
        isConditionMatched: isDescribed(conditionCase) && conditionCaseStatus === 'resolved',
        quoted: estimate,
      },
    );
    const offer = this.offerOf(manualReview === null ? estimateVnd : null, input.amountVnd, input.details);
    const nextQuote = tradeQuote && this.requote(tradeQuote, input.tradeItem, offer.amountVnd);
    this.change({
      status: 'awaiting_acceptance',
      finalOffer: offer,
      inspectedIssues,
      comparison,
      reviewRequest: null,
      tradeQuote: nextQuote,
    });
    return { offer, inspectedIssues, comparison, ...(nextQuote && { tradeQuote: nextQuote }) };
  }

  /** The customer disputes the inspection; nothing can be accepted until staff offer again. */
  requestReview(reason: string): Details {
    this.assertIn(['awaiting_acceptance'], 'There is no final offer to review.');
    this.change({ status: 'reinspection_requested', reviewRequest: reason });
    return { reason };
  }

  approveTradeRefund(adminUserId: number): Details {
    const { tradeQuote } = this.current;
    this.assertIn(['awaiting_acceptance'], 'No trade refund waits for approval.');
    if (tradeQuote?.status !== 'ready' || (tradeQuote.differenceVnd ?? 0) >= 0)
      throw unavailable('No trade refund waits for approval.');
    const approved = { ...tradeQuote, refundApprovedByUserId: tradeQuote.refundApprovedByUserId ?? adminUserId };
    this.change({ tradeQuote: approved });
    return { tradeQuote: approved };
  }

  accept(): Details {
    this.assertCaseResolved();
    const { finalOffer, tradeQuote } = this.current;
    this.assertIn(['awaiting_acceptance'], 'Accept only the current final offer.');
    if (!tradeQuote) {
      this.change({ status: 'awaiting_payout' });
      return { acceptedOffer: finalOffer };
    }
    if (tradeQuote.status !== 'ready' || tradeQuote.differenceVnd === null)
      throw new ConflictError('The trade quote is not complete yet.', { reason: 'TRADE_QUOTE_INCOMPLETE' });
    if (tradeQuote.differenceVnd < 0 && tradeQuote.refundApprovedByUserId === null)
      throw new ConflictError('An admin must approve what the shop pays back.', { reason: 'TRADE_REFUND_APPROVAL' });
    const accepted = { ...tradeQuote, status: 'accepted' } as const;
    this.change({ status: 'awaiting_payout', tradeQuote: accepted });
    return { acceptedOffer: finalOffer, acceptedTradeQuote: accepted };
  }

  reject(reason: string): Details {
    this.assertIn(['awaiting_acceptance', 'reinspection_requested'], 'No final offer waits for a decision.');
    this.change({ status: 'returning', returnTerms: null });
    return { reason };
  }

  /** A unit the shop already has goes back first. */
  cancel(reason: string): Details {
    if (this.isIn(BEFORE_DELIVERY)) this.change({ status: 'cancelled' });
    else if (this.isIn(['awaiting_item', ...INSPECTED])) this.change({ status: 'returning', returnTerms: null });
    else throw unavailable('This request can no longer be cancelled.');
    return { reason };
  }

  offerReturn(details: string): Details {
    this.assertIn(['returning'], 'Nothing has to go back.');
    if (this.current.returnTerms?.accepted) throw unavailable('Accepted return terms cannot change.');
    const returnTerms = { details, accepted: false, tracking: null };
    this.change({ returnTerms });
    return { returnTerms };
  }

  acceptReturn(): Details {
    const { returnTerms } = this.current;
    this.assertIn(['returning'], 'Nothing has to go back.');
    if (!returnTerms || returnTerms.accepted) throw unavailable('Review the current return terms first.');
    this.change({ returnTerms: { ...returnTerms, accepted: true } });
    return { acceptedReturnTerms: returnTerms };
  }

  dispatchReturn(tracking: string): Details {
    const { returnTerms } = this.current;
    this.assertIn(['returning'], 'Nothing has to go back.');
    if (!returnTerms?.accepted) throw unavailable('The customer has to accept the return terms first.');
    this.change({ status: 'cancelled', returnTerms: { ...returnTerms, tracking } });
    return { tracking };
  }

  /** The exact accepted amount moved: the unit is the shop's now. */
  settle(amountVnd: number, now: Date): ISettlement {
    const { status, finalOffer, tradeQuote } = this.current;
    const owedVnd = tradeQuote ? Math.abs(tradeQuote.differenceVnd ?? 0) : finalOffer?.amountVnd;
    if (status !== 'awaiting_payout' || (tradeQuote && tradeQuote.status !== 'accepted') || owedVnd !== amountVnd)
      throw unavailable('Pay the exact accepted amount, once.');
    this.change({
      status: 'completed',
      ownershipTransferredAt: now,
      tradeQuote: tradeQuote && { ...tradeQuote, status: 'settled' },
    });
    return { amountVnd, direction: (tradeQuote?.differenceVnd ?? 0) > 0 ? 'customer_pays' : 'shop_pays' };
  }

  /** The unit can only become the product of its own model and approved conditions. */
  assertBecomes(product: { readonly id: number; readonly modelCode: string | null }): void {
    const { status, asset, conditionCase, conditionCaseStatus, productId, finalOffer } = this.current;
    if (status !== 'completed' || !finalOffer) throw unavailable('The unit is not the property of the shop yet.');
    if (product.modelCode !== asset.modelCode) throw unavailable('Choose the product of the same model.');
    if (conditionCase && (conditionCase.productId !== product.id || conditionCaseStatus !== 'resolved'))
      throw unavailable('The product is not the approved combination of conditions.');
    if (productId !== null && productId !== product.id)
      throw unavailable('The unit is already in stock as another product.');
  }

  /** An admin checked the product before it goes on sale. */
  recordReview(): void {
    this.change({});
  }

  takeIntoStock(productId: number): void {
    this.change({ productId });
  }

  publish(): void {
    this.change({});
  }

  /** An admin decided what the unit is. A new price starts the offers again. */
  decideCase(decision: ICaseDecision): Details {
    const { status, conditionCase } = this.current;
    if (!conditionCase) throw unavailable('The request has no condition to decide about.');
    this.assertIn(BEFORE_FINAL_OFFER, 'The conditions cannot change after the customer accepted.');
    const common = { conditionCaseStatus: decision.result, conditionCaseReviewNote: decision.note };
    if (decision.result === 'resolved') {
      const { salePriceVnd, productId, itemTypeKey } = decision.conditionCase;
      this.change({
        ...common,
        conditionCase: decision.conditionCase,
        referenceProductId: productId,
        referenceCondition: itemTypeKey,
        estimate: estimateBuyback(salePriceVnd, [], { isApproved: true, isConditionMatched: true }),
        preliminaryOffer: null,
        finalOffer: null,
        status: BEFORE_DELIVERY.includes(status) ? 'submitted' : status === 'awaiting_item' ? status : 'inspecting',
      });
    } else if (decision.result === 'needs_evidence' && BEFORE_DELIVERY.includes(status))
      this.change({ ...common, status: 'need_more_evidence', evidenceRequest: decision.note });
    else this.change(common);
    return { before: conditionCase, resolved: this.current.conditionCase, details: decision.note };
  }

  private requote(quote: ITradeQuote, item: ITradeItem | null, buybackVnd: number): ITradeQuote {
    const itemPriceVnd = item ? memberPriceVnd(item.listPriceVnd) : quote.itemPriceVnd;
    return {
      ...quote,
      revision: quote.revision + 1,
      itemPriceVnd,
      buybackVnd,
      differenceVnd: itemPriceVnd - buybackVnd,
      status: 'ready',
      refundApprovedByUserId: null,
    };
  }

  private offerOf(formulaVnd: number | null, chosenVnd: number | null, details: string): IOffer {
    const amountVnd = chosenVnd ?? formulaVnd;
    if (amountVnd === null)
      throw new InvalidRequestError('An admin has to price this unit.', { reason: 'MANUAL_PRICE_REQUIRED' });
    return { amountVnd, details, basis: amountVnd === formulaVnd ? 'formula' : 'manual' };
  }

  private assertCaseResolved(): void {
    const { conditionCase, conditionCaseStatus } = this.current;
    if (conditionCase && conditionCaseStatus !== 'resolved')
      throw new ConflictError('Approve the conditions and their price first.', { reason: 'CONDITION_CASE_PENDING' });
  }

  private assertIn(statuses: readonly BuybackStatus[], message: string): void {
    if (!this.isIn(statuses)) throw unavailable(message);
  }

  private isIn(statuses: readonly BuybackStatus[]): boolean {
    return statuses.includes(this.current.status);
  }

  private change(changes: Partial<IBuybackProps>): void {
    this.current = { ...this.current, ...changes, version: this.current.version + 1 };
  }
}
