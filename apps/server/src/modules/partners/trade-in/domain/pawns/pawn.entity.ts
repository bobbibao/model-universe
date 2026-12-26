import { ConflictError, ForbiddenError, InvalidRequestError } from '#common/domain/errors.js';
import type { ICaseDecision } from '../buybacks/buyback.entity.js';
import type { ConditionCaseStatus, IConditionCase, ItemType } from '../condition-cases/condition-case.policy.js';
import type { IDisposalStatement, ISurplusAccount } from './pawn-disposal.policy.js';
import {
  assertPrincipal,
  DAY_MS,
  estimatePawn,
  type IExtensionQuote,
  interestByDays,
  type IPawnEstimate,
  type IPawnFlow,
  type IPawnPolicy,
  isCompound,
  pawnStatement,
  quoteExtension,
} from './pawn-interest.policy.js';
import type { ITradeInAsset } from '../shared/trade-in-asset.js';

export const PAWN_STATUSES = [
  'submitted',
  'quoted',
  'accepted',
  'contract_confirmed',
  'in_custody',
  'active',
  'DUE_GRACE',
  'OVERDUE_REVIEW',
  'repaid',
  'returned',
  'cancelled',
  'disposed',
] as const;
export type PawnStatus = (typeof PAWN_STATUSES)[number];

/** After the due date, before the overdue review begins. */
const GRACE_MS = 2 * DAY_MS;
const MAX_EXTENSION_MS = 365 * DAY_MS;

export interface IPawnTerms {
  readonly conditionCase?: IConditionCase | null;
  readonly appraisalVnd: number;
  readonly principalVnd: number;
  readonly termDays: number;
  readonly contractText: string;
  readonly disposalAfterGrace: boolean;
  readonly policyVersion: number;
  readonly policy: IPawnPolicy;
}

/** Who confirmed something, when, and with which proof. */
export interface IGovernanceRecord {
  readonly by: number;
  readonly at: string;
  readonly reference: string;
  readonly evidenceIds?: readonly number[];
  readonly settlement?: IPawnBalance;
}

export interface IDisposalNotice extends Omit<IGovernanceRecord, 'at' | 'settlement'> {
  readonly servedAt: string;
  /** The first day the shop may act on it. */
  readonly eligibleAt: string;
  /** The due date it was about; an extension makes the notice void. */
  readonly dueAt?: string | undefined;
}

export interface IPawnGovernance {
  readonly identityVerified?: boolean;
  readonly ownershipVerified?: boolean;
  readonly disputed?: boolean;
  readonly documents?: IGovernanceRecord;
  readonly dispute?: { readonly by: number; readonly at: string; readonly reason: string };
  readonly resolution?: IGovernanceRecord;
  readonly notice?: IDisposalNotice;
  readonly complianceApproval?: IGovernanceRecord | null;
  readonly financeApproval?: IGovernanceRecord | null;
  readonly titleTransfer?: IGovernanceRecord | null;
}

/** The names are those of today's API; contracts keep the record. */
export interface IExtensionRequest extends Partial<IExtensionQuote> {
  readonly id?: string;
  readonly oldDueAt?: string;
  readonly proposedDueAt: string;
  readonly reason: string;
}

export interface IPawnSubmission {
  readonly userId: number;
  /** The same key is the same request, for ever. */
  readonly requestKey: string;
  readonly requestDigest: string;
  readonly asset: ITradeInAsset;
  readonly conditionCase: IConditionCase | null;
  readonly conditionCaseStatus: ConditionCaseStatus;
  readonly referenceProductId: number | null;
  readonly referenceCondition: ItemType;
  readonly webQuote: IPawnEstimate;
}

export interface IPawnProps extends Omit<IPawnSubmission, 'webQuote' | 'conditionCaseStatus'> {
  readonly id: number;
  readonly status: PawnStatus;
  readonly version: number;
  readonly webQuote: IPawnEstimate | null;
  readonly conditionCaseStatus: ConditionCaseStatus | null;
  readonly conditionCaseReviewNote: string | null;
  readonly terms: IPawnTerms | null;
  readonly contractReference: string | null;
  readonly contractEvidenceIds: readonly number[];
  readonly custodyAt: Date | null;
  readonly custodyReference: string | null;
  readonly disbursedAt: Date | null;
  readonly dueAt: Date | null;
  readonly paidAt: Date | null;
  readonly handbackAt: Date | null;
  readonly disposedAt: Date | null;
  readonly disposalStatement: IDisposalStatement | null;
  readonly disposalSettledAt: Date | null;
  readonly productId: number | null;
  readonly extensionRequest: IExtensionRequest | null;
  readonly governance: IPawnGovernance;
  readonly createdAt: Date;
}

export interface IPawnPayment extends IPawnFlow {
  /** The extension a prepayment was for. */
  readonly extensionRequestId: string | null;
}

/** What is owed at a moment. A contract signed before the compound rule has only the first four amounts. */
export interface IPawnBalance {
  readonly asOf: Date;
  readonly days: number;
  readonly interestVnd: number;
  readonly capped: boolean;
  readonly collectedVnd: number;
  readonly remainingVnd: number;
  readonly principalOutstandingVnd?: number;
  readonly interestOutstandingVnd?: number;
  readonly availableCreditVnd?: number;
  readonly surplusCreditVnd?: number;
  readonly creditAppliedVnd?: number;
}

/** How a payment of the customer divides. */
export interface IRedemptionSplit {
  readonly principalVnd: number;
  readonly interestVnd: number;
  /** Prepaid interest used with it. */
  readonly creditAppliedVnd: number;
}

type Details = Readonly<Record<string, unknown>>;

const BEFORE_CUSTODY: readonly PawnStatus[] = ['submitted', 'quoted', 'accepted', 'contract_confirmed'];
const BEFORE_MONEY: readonly PawnStatus[] = [...BEFORE_CUSTODY, 'in_custody'];
/** The money is out and the unit is in custody. */
export const RUNNING: readonly PawnStatus[] = ['active', 'DUE_GRACE', 'OVERDUE_REVIEW'];
const EXTENDABLE: readonly PawnStatus[] = ['active', 'DUE_GRACE'];

const unavailable = (message: string) => new ConflictError(message, { reason: 'PAWN_STATE_CHANGED' });

const creditFor = (requestId: string | undefined, payments: readonly IPawnPayment[]): number =>
  payments
    .filter(({ kind, extensionRequestId }) => kind === 'extension_credit' && extensionRequestId === requestId)
    .reduce((sum, { amountVnd }) => sum + amountVnd, 0);

/** The transfers of a contract name it like this on the bank statement. */
export const pawnCode = (id: number): string => `CC${id}`;

/** A loan on a unit the shop keeps until it is repaid. Every method is one step, and answers its history. */
export class Pawn {
  private constructor(private current: IPawnProps) {}

  static submit(id: number, submission: IPawnSubmission, now: Date): Pawn {
    return new Pawn({
      ...submission,
      id,
      status: 'submitted',
      version: 0,
      conditionCaseReviewNote: null,
      terms: null,
      contractReference: null,
      contractEvidenceIds: [],
      custodyAt: null,
      custodyReference: null,
      disbursedAt: null,
      dueAt: null,
      paidAt: null,
      handbackAt: null,
      disposedAt: null,
      disposalStatement: null,
      disposalSettledAt: null,
      productId: null,
      extensionRequest: null,
      governance: {},
      createdAt: now,
    });
  }

  /** For repositories only. */
  static restore(props: IPawnProps): Pawn {
    return new Pawn(props);
  }

  get props(): IPawnProps {
    return this.current;
  }

  get isRunning(): boolean {
    return this.isIn(RUNNING);
  }

  assertSameRequest({ requestDigest }: Pick<IPawnSubmission, 'requestDigest'>): void {
    if (this.current.requestDigest !== requestDigest)
      throw new ConflictError('This key was used for another unit or other evidence.');
  }

  assertVersion(expectedVersion: number): void {
    if (this.current.version !== expectedVersion)
      throw unavailable('The contract changed. Review its current version.');
  }

  /** Before a disposal; afterwards the ledger of the disposal says what is owed. */
  balance(payments: readonly IPawnPayment[], at: Date): IPawnBalance {
    const { terms, disbursedAt, paidAt, handbackAt } = this.current;
    const collectedVnd = payments
      .filter(({ kind }) => kind === 'redemption')
      .reduce((sum, { amountVnd }) => sum + amountVnd, 0);
    if (!terms || !disbursedAt)
      return { asOf: at, days: 0, interestVnd: 0, capped: false, collectedVnd, remainingVnd: 0 };
    const { principalVnd, policy } = terms;
    if (isCompound(policy)) {
      const statement = pawnStatement(principalVnd, policy, disbursedAt, at, payments, paidAt ?? handbackAt);
      const { days, interestVnd, remainingVnd, principalOutstandingVnd, interestOutstandingVnd } = statement;
      const { availableCreditVnd, surplusCreditVnd, creditAppliedVnd } = statement;
      return {
        asOf: at,
        days,
        interestVnd,
        capped: statement.capped,
        collectedVnd,
        remainingVnd,
        principalOutstandingVnd,
        interestOutstandingVnd,
        availableCreditVnd,
        surplusCreditVnd,
        creditAppliedVnd,
      };
    }
    const stoppedAt = handbackAt ?? (policy.interestStopEvent === 'verified_repayment' ? paidAt : null) ?? at;
    const interest = interestByDays(principalVnd, policy, disbursedAt, stoppedAt);
    const remainingVnd = Math.max(0, principalVnd + interest.interestVnd - collectedVnd);
    return { asOf: at, ...interest, collectedVnd, remainingVnd };
  }

  /** The prepayment staff verified for the extension the customer asked for. */
  extensionCredit(payments: readonly IPawnPayment[]): number {
    return creditFor(this.current.extensionRequest?.id, payments);
  }

  quote(terms: Omit<IPawnTerms, 'conditionCase'>): Details {
    this.assertUndisputed();
    this.assertCaseResolved();
    this.assertIn(BEFORE_MONEY, 'The terms cannot change after the money was paid out.');
    assertPrincipal(terms.appraisalVnd, terms.principalVnd);
    const { conditionCase } = this.current;
    if (!conditionCase?.approvedAt || !conditionCase.salePriceVnd)
      throw unavailable('Approve the price of this product and its conditions first.');
    const quoted: IPawnTerms = { conditionCase, ...terms };
    this.change({ terms: quoted, status: 'quoted', contractReference: null, contractEvidenceIds: [] });
    return { terms: quoted };
  }

  accept(isDisposalAccepted: boolean): Details {
    this.assertUndisputed();
    this.assertCaseResolved();
    const { terms } = this.current;
    this.assertIn(['quoted'], 'There are no terms to accept.');
    if (isDisposalAccepted !== terms?.disposalAfterGrace)
      throw unavailable('Accept the exact current interest, term and disposal agreement.');
    this.change({ status: 'accepted' });
    return { acceptedTerms: terms };
  }

  attachContract(contractEvidenceIds: readonly number[]): Details {
    this.assertUndisputed();
    this.assertIn(['accepted'], 'Upload the signed agreement after accepting its terms.');
    if (this.current.contractEvidenceIds.length > 0) throw unavailable('The signed agreement is already uploaded.');
    this.change({ contractEvidenceIds });
    return { contractEvidenceIds };
  }

  confirmContract(contractReference: string): Details {
    this.assertUndisputed();
    const { custodyAt, contractEvidenceIds, terms } = this.current;
    this.assertIn(['accepted'], 'The customer has to accept the terms first.');
    if (contractEvidenceIds.length === 0) throw unavailable('The customer has to upload the signed agreement first.');
    this.change({ status: custodyAt ? 'in_custody' : 'contract_confirmed', contractReference });
    return { contractReference, terms, contractEvidenceIds };
  }

  receiveAsset(custodyReference: string, inspection: string, now: Date): Details {
    this.assertUndisputed();
    if (!this.hasVerifiedPapers) throw unavailable('Verify who the customer is and that the unit is theirs first.');
    this.assertIn(['contract_confirmed'], 'Confirm the signed agreement first.');
    this.change({ status: 'in_custody', custodyAt: now, custodyReference });
    return { inspection, custodyReference };
  }

  verifyDocuments(documents: IGovernanceRecord): Details {
    this.assertUndisputed();
    if (this.current.disbursedAt) throw unavailable('The papers are verified before the money is paid out.');
    this.govern({ identityVerified: true, ownershipVerified: true, documents });
    return { documentReference: documents.reference };
  }

  requestExtension(
    input: { readonly id: string; readonly proposedDueAt: Date; readonly reason: string },
    payments: readonly IPawnPayment[],
    now: Date,
  ): Details {
    this.assertUndisputed();
    const { dueAt, extensionRequest } = this.current;
    const { proposedDueAt } = input;
    this.assertIn(EXTENDABLE, 'Only a running contract can be extended.');
    if (extensionRequest) throw unavailable('Another extension already waits for a decision.');
    const quote = this.quoteExtension(proposedDueAt, payments);
    if (!dueAt || proposedDueAt <= dueAt || proposedDueAt <= now || +proposedDueAt > +dueAt + MAX_EXTENSION_MS)
      throw new InvalidRequestError('Ask for a later due date, at most one year later.');
    if (!quote.eligible) throw unavailable('The debt with interest would be more than 80% of the appraisal.');
    const request = {
      id: input.id,
      oldDueAt: dueAt.toISOString(),
      proposedDueAt: proposedDueAt.toISOString(),
      reason: input.reason,
      ...quote,
    };
    this.change({ extensionRequest: request });
    return { extensionRequest: request };
  }

  decideExtension(isAccepted: boolean, reason: string, payments: readonly IPawnPayment[], now: Date): Details {
    this.assertUndisputed();
    const { extensionRequest: request, dueAt: oldDueAt, status } = this.current;
    this.assertIn(RUNNING, 'Only a running contract can be extended.');
    if (!request) throw unavailable('No extension waits for a decision.');
    const decision = { oldDueAt, request, accepted: isAccepted, reason };
    if (!isAccepted) {
      this.change({ extensionRequest: null });
      return decision;
    }
    const dueAt = new Date(request.proposedDueAt);
    if (status === 'OVERDUE_REVIEW' || dueAt <= now)
      throw unavailable('A contract in overdue review cannot be extended; refuse the request.');
    const quote = this.quoteExtension(dueAt, payments);
    const creditVerifiedVnd = creditFor(request.id, payments);
    if (!quote.eligible || creditVerifiedVnd < quote.creditDueVnd)
      throw unavailable('Verify the prepaid interest and the limit of 80% first.');
    this.change({ dueAt, status: 'active', extensionRequest: null });
    return { ...decision, quote, creditVerifiedVnd };
  }

  handBack(reason: string, settlement: IPawnBalance, now: Date): Details {
    this.assertUndisputed();
    const { custodyAt, disbursedAt } = this.current;
    const isBeforeMoney = !disbursedAt && this.isIn(['quoted', 'accepted', 'contract_confirmed', 'in_custody']);
    if (!custodyAt || !(this.isIn(['repaid']) || isBeforeMoney))
      throw unavailable('The unit goes back after everything was repaid, or before any money was paid out.');
    if (disbursedAt && settlement.remainingVnd !== 0) throw unavailable('Settle the remaining interest first.');
    this.change({ status: disbursedAt ? 'returned' : 'cancelled', handbackAt: now });
    return { reason, settlement };
  }

  raiseDispute(dispute: { readonly by: number; readonly at: string; readonly reason: string }): Details {
    this.govern({
      disputed: true,
      dispute,
      complianceApproval: null,
      financeApproval: null,
      titleTransfer: null,
    });
    return { dispute };
  }

  resolveDispute(resolution: IGovernanceRecord): Details {
    this.govern({ disputed: false, resolution });
    return { resolution: resolution.reference };
  }

  recordNotice(notice: Omit<IDisposalNotice, 'dueAt'>): Details {
    this.assertUndisputed();
    this.assertIn(['OVERDUE_REVIEW'], 'A notice needs an overdue contract.');
    const recorded = { ...notice, dueAt: this.current.dueAt?.toISOString() };
    this.govern({ notice: recorded, complianceApproval: null, financeApproval: null });
    return { notice: recorded };
  }

  /** Compliance first, then finance, and never the same person. */
  approveDisposal(scope: 'compliance' | 'finance', approval: IGovernanceRecord, now: Date): Details {
    this.assertUndisputed();
    const { dueAt, governance } = this.current;
    this.assertIn(['OVERDUE_REVIEW'], 'Only an overdue contract can be disposed of.');
    if (governance.notice?.dueAt !== dueAt?.toISOString() || !this.isNoticeOver(now))
      throw unavailable('The notice and its waiting period come first.');
    if (scope === 'compliance') this.govern({ complianceApproval: approval, financeApproval: null });
    else {
      if (!governance.complianceApproval || governance.complianceApproval.by === approval.by)
        throw new ForbiddenError('Finance and compliance must be two people.', {
          reason: 'PAWN_TWO_APPROVERS_REQUIRED',
        });
      this.govern({ financeApproval: approval });
    }
    return { approval };
  }

  dispose(
    input: { readonly reason: string; readonly disposalReference: string },
    settlement: IPawnBalance,
    now: Date,
  ): Details {
    this.assertUndisputed();
    const { terms, dueAt, extensionRequest, governance } = this.current;
    const { complianceApproval, financeApproval } = governance;
    this.assertIn(['OVERDUE_REVIEW'], 'Only an overdue contract can be disposed of.');
    if (!terms?.disposalAfterGrace) throw unavailable('The signed agreement does not allow a disposal.');
    if (!dueAt || extensionRequest || +now < +dueAt + GRACE_MS || !this.isNoticeOver(now))
      throw unavailable('Wait for the grace and notice periods, and decide about the extension first.');
    if (!complianceApproval || !financeApproval || complianceApproval.by === financeApproval.by)
      throw unavailable('Compliance and finance have to approve the disposal first.');
    this.assertMayMoveMoney();
    this.change({ status: 'disposed', disposedAt: now });
    return { ...input, settlement };
  }

  transferTitle(titleTransfer: IGovernanceRecord): Details {
    this.assertUndisputed();
    this.assertIn(['disposed'], 'The disposal comes first.');
    this.govern({ titleTransfer });
    return { titleTransfer };
  }

  cancel(reason: string): Details {
    const { custodyAt, disbursedAt } = this.current;
    if (custodyAt || disbursedAt || !this.isIn(BEFORE_CUSTODY))
      throw unavailable('The shop has the unit: it has to be handed back or repaid.');
    this.change({ status: 'cancelled' });
    return { reason };
  }

  addCaseEvidence(evidenceIds: readonly number[]): Details {
    if (this.current.conditionCaseStatus !== 'needs_evidence')
      throw unavailable('The shop has not asked for more evidence.');
    this.change({ conditionCaseStatus: 'pending' });
    return { evidenceIds };
  }

  /** An admin decided what the unit is. A new price starts the terms again. */
  decideCase(decision: ICaseDecision): Details {
    const { conditionCase } = this.current;
    if (!conditionCase) throw unavailable('The request has no condition to decide about.');
    this.assertIn(['submitted', 'quoted'], 'The conditions cannot change after the customer accepted.');
    this.change({
      conditionCaseStatus: decision.result,
      conditionCaseReviewNote: decision.note,
      ...(decision.result === 'resolved' && {
        conditionCase: decision.conditionCase,
        referenceProductId: decision.conditionCase.productId,
        referenceCondition: decision.conditionCase.itemTypeKey,
        webQuote: estimatePawn(decision.conditionCase.salePriceVnd, true),
        terms: null,
        status: 'submitted',
      }),
    });
    return { before: conditionCase, resolved: this.current.conditionCase, details: decision.note };
  }

  /** The state the due date asks for; answers it when it changed. */
  followDueDate(now: Date): PawnStatus | null {
    const { dueAt, status } = this.current;
    if (!dueAt || !this.isRunning) return null;
    const next = now < dueAt ? 'active' : +now < +dueAt + GRACE_MS ? 'DUE_GRACE' : 'OVERDUE_REVIEW';
    if (status === next) return null;
    this.change({ status: next });
    return next;
  }

  /** The exact signed principal, once, for a unit in custody. */
  disburse(amountVnd: number, now: Date): void {
    const { principalVnd, termDays } = this.signedTerms();
    if (!this.isIn(['in_custody']) || this.current.disbursedAt || amountVnd !== principalVnd)
      throw unavailable('Pay out the exact signed principal, once, after the unit is in custody.');
    this.moveMoney({ status: 'active', disbursedAt: now, dueAt: new Date(+now + termDays * DAY_MS) });
  }

  /** Prepaid interest for an extension; answers for which. */
  prepayExtension(amountVnd: number, payments: readonly IPawnPayment[]): string {
    this.signedTerms();
    const { extensionRequest } = this.current;
    if (!this.isIn(EXTENDABLE) || !extensionRequest?.id) throw unavailable('The customer has to ask for an extension.');
    const quote = this.quoteExtension(new Date(extensionRequest.proposedDueAt), payments);
    if (!quote.eligible || amountVnd > quote.creditDueVnd - creditFor(extensionRequest.id, payments))
      throw unavailable('This is more than the interest that is still missing for the extension.');
    this.moveMoney({});
    return extensionRequest.id;
  }

  /** Interest first, then principal. The contract is repaid when nothing remains. */
  redeem(amountVnd: number, payments: readonly IPawnPayment[], now: Date): IRedemptionSplit {
    const terms = this.signedTerms();
    const { paidAt } = this.current;
    if (!this.isIn([...RUNNING, 'repaid'])) throw unavailable('Only a contract that was paid out can be repaid.');
    const balance = this.balance(payments, now);
    if (balance.remainingVnd < 1 || amountVnd > balance.remainingVnd)
      throw unavailable('The payment is more than what is still owed.');
    const isLast = amountVnd === balance.remainingVnd;
    if (!isCompound(terms.policy) && !isLast) throw unavailable('This contract has to be settled in one payment.');
    this.moveMoney(isLast ? { status: 'repaid', paidAt: paidAt ?? now } : {});
    if (!isCompound(terms.policy)) {
      const principalVnd = paidAt ? 0 : terms.principalVnd;
      return { principalVnd, interestVnd: amountVnd - principalVnd, creditAppliedVnd: 0 };
    }
    const { creditAppliedVnd = 0, interestOutstandingVnd = 0, principalOutstandingVnd = 0 } = balance;
    const cashInterestVnd = Math.min(amountVnd, interestOutstandingVnd - creditAppliedVnd);
    return {
      principalVnd: Math.min(principalOutstandingVnd, amountVnd - cashInterestVnd),
      interestVnd: cashInterestVnd + creditAppliedVnd,
      creditAppliedVnd,
    };
  }

  /** Why the prepaid interest nobody used cannot go back now. */
  creditRefusal(): ConflictError | null {
    const { paidAt, governance } = this.current;
    return paidAt && this.isIn(['repaid', 'returned']) && !governance.disputed
      ? null
      : unavailable('The loan has to be repaid before prepaid interest goes back.');
  }

  /** The money of a disposal needs the disposal itself, the title and the approved policy. */
  assertDisposed(): {
    readonly terms: IPawnTerms;
    readonly disbursedAt: Date;
    readonly disposedAt: Date;
    readonly titleTransfer: IGovernanceRecord;
  } {
    const { terms, disbursedAt, disposedAt, governance } = this.current;
    const { titleTransfer } = governance;
    if (!this.isIn(['disposed']) || governance.disputed || !titleTransfer || !terms || !disbursedAt || !disposedAt)
      throw new ConflictError('Only a contract that was disposed of can be settled.', {
        reason: 'PAWN_DISPOSAL_REQUIRED',
      });
    this.assertPolicyApproved(terms.policy);
    return { terms, disbursedAt, disposedAt, titleTransfer };
  }

  offerDisposal(statement: IDisposalStatement): Details {
    if (this.current.disposalStatement?.status === 'accepted')
      throw unavailable('The customer has to withdraw the accepted statement first.');
    this.change({ disposalStatement: statement });
    return { statement };
  }

  withdrawDisposal(reason: string): Details {
    const { disposalStatement: statement } = this.current;
    if (!statement) throw unavailable('There is no statement to decide about.');
    this.change({ disposalStatement: null });
    return { statement, reason };
  }

  acceptDisposal(input: {
    readonly signatureEvidenceIds: readonly number[];
    readonly isAccrualAcknowledged: boolean;
    readonly payoutAccount: ISurplusAccount | null;
  }): Details {
    const { disposalStatement, terms } = this.current;
    if (disposalStatement?.status !== 'offered') throw unavailable('There is no statement to decide about.');
    if (terms && isCompound(terms.policy) && !input.isAccrualAcknowledged)
      throw new InvalidRequestError('Acknowledge that interest goes on until everything is settled.');
    if (disposalStatement.surplusVnd > 0 && !input.payoutAccount)
      throw new InvalidRequestError('Name the account that receives the surplus.');
    const statement: IDisposalStatement = {
      ...disposalStatement,
      status: 'accepted',
      accrualAcknowledged: input.isAccrualAcknowledged,
      signatureEvidenceIds: input.signatureEvidenceIds,
      payoutAccount: disposalStatement.surplusVnd > 0 ? input.payoutAccount : null,
    };
    this.change({ disposalStatement: statement });
    return { statement };
  }

  signedStatement(): IDisposalStatement {
    const { disposalStatement: statement } = this.current;
    if (statement?.status !== 'accepted' || statement.signatureEvidenceIds.length === 0)
      throw unavailable('The customer has to accept and sign the current statement first.');
    return statement;
  }

  /** The ledger of the disposal changed; `isSettled` when nothing is owed any more. */
  recordDisposalMoney(isSettled: boolean, now: Date): void {
    this.change({
      disposalStatement: null,
      disposalSettledAt: this.current.disposalSettledAt ?? (isSettled ? now : null),
    });
  }

  /** The unit can only become the product of its own model and approved conditions. */
  assertBecomes(product: { readonly id: number; readonly modelCode: string | null }): void {
    const { asset, conditionCase, conditionCaseStatus, productId } = this.current;
    this.assertDisposed();
    this.assertMayMoveMoney();
    if (product.modelCode !== asset.modelCode) throw unavailable('Choose the product of the same model.');
    if (conditionCase && (conditionCase.productId !== product.id || conditionCaseStatus !== 'resolved'))
      throw unavailable('The product is not the approved combination of conditions.');
    if (productId !== null && productId !== product.id)
      throw unavailable('The unit is already in stock as another product.');
  }

  takeIntoStock(productId: number): void {
    this.change({ productId });
  }

  publish(): void {
    this.change({});
  }

  private quoteExtension(proposedDueAt: Date, payments: readonly IPawnPayment[]): IExtensionQuote {
    const { terms, disbursedAt, dueAt } = this.current;
    if (!terms || !disbursedAt || !dueAt || !isCompound(terms.policy))
      throw unavailable('This contract cannot be extended online; the customer has to contact the shop.');
    if (proposedDueAt <= dueAt) throw new InvalidRequestError('Ask for a later due date, at most one year later.');
    return quoteExtension(terms, { disbursedAt, dueAt, proposedDueAt }, payments);
  }

  private signedTerms(): IPawnTerms {
    const { terms, contractReference, custodyAt } = this.current;
    if (!terms || !contractReference || !custodyAt)
      throw unavailable('The signed agreement and the unit have to be in the shop first.');
    this.assertMayMoveMoney();
    return terms;
  }

  /** The owner's approval of the policy, the papers of the customer, and no dispute. */
  private assertMayMoveMoney(): void {
    const { terms, governance } = this.current;
    if (!terms || !this.hasVerifiedPapers || governance.disputed)
      throw unavailable('Verify the papers and resolve every dispute before money moves.');
    this.assertPolicyApproved(terms.policy);
  }

  private assertPolicyApproved({ legalMode, legalApprovedBy, legalReference }: IPawnPolicy): void {
    if (legalMode !== 'approved' || !legalApprovedBy || !legalReference)
      throw new ConflictError('The policy of this contract is not approved for real money.', {
        reason: 'POLICY_APPROVAL_REQUIRED',
      });
  }

  private assertCaseResolved(): void {
    const { conditionCase, conditionCaseStatus } = this.current;
    if (conditionCase && conditionCaseStatus !== 'resolved')
      throw new ConflictError('Approve the conditions and their price first.', { reason: 'CONDITION_CASE_PENDING' });
  }

  private assertUndisputed(): void {
    if (this.current.governance.disputed) throw unavailable('Resolve the dispute first.');
  }

  private assertIn(statuses: readonly PawnStatus[], message: string): void {
    if (!this.isIn(statuses)) throw unavailable(message);
  }

  private isIn(statuses: readonly PawnStatus[]): boolean {
    return statuses.includes(this.current.status);
  }

  private get hasVerifiedPapers(): boolean {
    const { governance } = this.current;
    return Boolean(governance.identityVerified && governance.ownershipVerified);
  }

  private isNoticeOver(now: Date): boolean {
    const { notice } = this.current.governance;
    return notice !== undefined && new Date(notice.eligibleAt) <= now;
  }

  private govern(changes: Partial<IPawnGovernance>): void {
    this.change({ governance: { ...this.current.governance, ...changes } });
  }

  /** Approvals of a disposal were about the balance before this payment. */
  private moveMoney(changes: Partial<IPawnProps>): void {
    const governance = { ...this.current.governance, financeApproval: null, complianceApproval: null };
    this.change({ ...changes, governance });
  }

  private change(changes: Partial<IPawnProps>): void {
    this.current = { ...this.current, ...changes, version: this.current.version + 1 };
  }
}
