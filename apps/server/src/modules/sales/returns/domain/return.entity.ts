import { ConflictError, InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import { evidenceDeadline, isAwaitingEvidence, isConfirmed } from './complaint.policy.js';

export const RETURN_STATUSES = ['REQUESTED', 'RECEIVED', 'REJECTED'] as const;
export const RETURN_REASONS = [
  'defective',
  'not_as_described',
  'changed_mind',
  'other',
  'wrong_item',
  'missing_accessories',
  'undisclosed_defect',
  'shipping_damage',
] as const;
export const RECEIVED_CONDITIONS = ['new', 'open_box', 'damaged'] as const;
export const SUPPORT_OUTCOMES = [
  'parts',
  'exchange',
  'repair',
  'partial_refund',
  'full_refund',
  'compensation',
] as const;
export const RESOLUTION_STATUSES = ['pending', 'offered', 'accepted', 'rejected', 'resolved'] as const;

type ReturnStatus = (typeof RETURN_STATUSES)[number];
export type ReturnReason = (typeof RETURN_REASONS)[number];
type ReceivedCondition = (typeof RECEIVED_CONDITIONS)[number];
export type SupportOutcome = (typeof SUPPORT_OUTCOMES)[number];
export type ResolutionStatus = (typeof RESOLUTION_STATUSES)[number];

export interface IReturnLine {
  readonly id: number;
  readonly orderItemId: number;
  readonly quantity: number;
  readonly reason: ReturnReason;
  /** What staff found when the goods arrived. */
  readonly condition: ReceivedCondition | null;
  /** What the shop proposed to give back then. */
  readonly refundAmountVnd: number | null;
  readonly restockedAt: Date | null;
}

/** What the customer gets from the shelf, as it was when the shop offered it. */
export interface IReplacement {
  readonly productId: number;
  readonly name: string;
  readonly sku: string;
  readonly imageUrl: string;
  readonly quantity: number;
  readonly condition: string;
  readonly scale: string | null;
  readonly defects: readonly string[];
  readonly includedAccessories: readonly string[];
  readonly assemblyState: string;
  readonly boxCondition: string | null;
}

export interface ISupportTerms {
  readonly outcome: SupportOutcome;
  readonly details: string;
  /** 0 when no money goes back. */
  readonly refundVnd: number;
  readonly replacement?: IReplacement | null;
}

export interface IEvidenceRequest {
  readonly note: string;
  /** Until then the customer may answer, and the shop may not reject. */
  readonly dueAt: Date;
}

export interface IReturnProps {
  readonly id: number;
  readonly orderId: number;
  readonly customerUserId: number;
  readonly status: ReturnStatus;
  readonly customerNote: string | null;
  readonly adminNote: string | null;
  readonly receivedAt: Date | null;
  readonly processedAt: Date | null;
  readonly processedByUserId: number | null;
  /** Goes up with every offer: an answer names the offer it is about. */
  readonly resolutionVersion: number;
  /** `null` for a return from before the shop made offers. */
  readonly resolutionStatus: ResolutionStatus | null;
  readonly resolutionTerms: ISupportTerms | null;
  /** The replacement left the shelf when the customer accepted. */
  readonly isReplacementReserved: boolean;
  /** The shop agreed that something is wrong. It promises no money yet. */
  readonly confirmedAt: Date | null;
  readonly confirmedByUserId: number | null;
  /** An admin wrote down what the customer told the shop elsewhere. */
  readonly isOpenedByShop: boolean;
  /** What the shop still wants to see; `null` once the customer sent it or the shop agreed. */
  readonly evidenceRequest: IEvidenceRequest | null;
  readonly createdAt: Date;
  readonly lines: readonly IReturnLine[];
}

export interface IFinding {
  readonly lineId: number;
  readonly condition: ReceivedCondition;
  readonly refundAmountVnd: number;
}

const isMoneyOutcome = (outcome: SupportOutcome): boolean =>
  outcome === 'partial_refund' || outcome === 'full_refund' || outcome === 'compensation';

/** Goods, parts or a repair, which staff hand over; the other outcomes are money. */
export const needsHandover = ({ outcome }: ISupportTerms): boolean => !isMoneyOutcome(outcome);

/** Goods a customer wants to give back, and what the shop and the customer agree on. */
export class ReturnRequest {
  private constructor(private current: IReturnProps) {}

  static restore(props: IReturnProps): ReturnRequest {
    return new ReturnRequest(props);
  }

  get props(): IReturnProps {
    return this.current;
  }

  /** The shop agrees that something is wrong: now there is a code, and an offer can follow. */
  confirm(adminUserId: number, now: Date): void {
    this.assertWaiting();
    if (isConfirmed(this.current))
      throw new ConflictError('The complaint was confirmed already.', { reason: 'ALREADY_CONFIRMED' });
    this.change({ confirmedAt: now, confirmedByUserId: adminUserId, evidenceRequest: null });
  }

  /** What the customer sent does not show enough. Asked again, the time starts anew. */
  askForEvidence(note: string, now: Date): IEvidenceRequest {
    this.assertWaiting();
    if (isConfirmed(this.current))
      throw new ConflictError('The complaint was confirmed already.', { reason: 'ALREADY_CONFIRMED' });
    const evidenceRequest = { note, dueAt: evidenceDeadline(now) };
    this.change({ evidenceRequest });
    return evidenceRequest;
  }

  /** The customer sent what the shop asked for. */
  takeEvidence(now: Date): void {
    const { status, evidenceRequest } = this.current;
    if (status !== 'REQUESTED' || !evidenceRequest)
      throw new ConflictError('The shop did not ask for more evidence.', { reason: 'NO_EVIDENCE_REQUEST' });
    if (now > evidenceRequest.dueAt)
      throw new ConflictError('The time to send more evidence is over. Write to the shop.', {
        reason: 'EVIDENCE_TOO_LATE',
      });
    this.change({ evidenceRequest: null });
  }

  /** The goods arrived. `maxRefunds`: by line, the most the customer can get back. */
  receive(
    findings: readonly IFinding[],
    maxRefunds: ReadonlyMap<number, number>,
    adminNote: string | null,
    adminUserId: number,
    now: Date,
  ): void {
    this.assertWaiting();
    this.assertConfirmed();
    const found = new Map(findings.map((finding) => [finding.lineId, finding]));
    if (found.size !== findings.length || found.size !== this.current.lines.length)
      throw new InvalidRequestError('Say once for every line what arrived.');
    const lines = this.current.lines.map((line) => {
      const finding = found.get(line.id);
      if (!finding) throw new InvalidRequestError('Say once for every line what arrived.');
      const { condition, refundAmountVnd } = finding;
      const maxVnd = maxRefunds.get(line.id) ?? 0;
      if (refundAmountVnd > maxVnd)
        throw new InvalidRequestError(`At most ${maxVnd} VND can go back for line ${line.id}.`, {
          reason: 'REFUND_TOO_HIGH',
        });
      return { ...line, condition, refundAmountVnd };
    });
    this.close('RECEIVED', { adminNote, receivedAt: now, lines }, adminUserId, now);
  }

  reject(adminNote: string, adminUserId: number, now: Date): void {
    this.assertWaiting();
    const { resolutionStatus } = this.current;
    if (isAwaitingEvidence(this.current, now))
      throw new ConflictError('The customer still has time to send the evidence the shop asked for.', {
        reason: 'EVIDENCE_PENDING',
      });
    if (resolutionStatus === 'accepted' || resolutionStatus === 'resolved')
      throw new ConflictError('The customer accepted an offer, so the shop has to keep it.', {
        reason: 'OFFER_ACCEPTED',
      });
    this.close('REJECTED', { adminNote }, adminUserId, now);
  }

  offer(terms: ISupportTerms): void {
    const { status, resolutionStatus, resolutionVersion } = this.current;
    if (status === 'REJECTED' || resolutionStatus === 'accepted' || resolutionStatus === 'resolved')
      throw new ConflictError('No other offer can be made for this return.', { reason: 'RETURN_CLOSED' });
    this.assertConfirmed();
    this.change({ resolutionTerms: terms, resolutionStatus: 'offered', resolutionVersion: resolutionVersion + 1 });
  }

  /** Whoever saw another offer has to read this one first. */
  assertVersion(version: number): void {
    if (this.current.resolutionVersion !== version)
      throw new ConflictError('The offer changed. Read its current terms first.', { reason: 'VERSION_CONFLICT' });
  }

  /** The terms the customer now accepts or rejects; `null` when the customer gave the same answer before. */
  answer(decision: 'accepted' | 'rejected'): ISupportTerms | null {
    const { resolutionStatus, resolutionTerms } = this.current;
    if (resolutionStatus === decision) return null;
    if (resolutionStatus !== 'offered' || !resolutionTerms)
      throw new ConflictError('There is no open offer.', { reason: 'NO_OPEN_OFFER' });
    this.change({
      resolutionStatus: decision,
      isReplacementReserved: decision === 'accepted' && Boolean(resolutionTerms.replacement),
    });
    return resolutionTerms;
  }

  /** The shop did what the customer accepted. */
  resolve(): ISupportTerms {
    const { resolutionStatus, resolutionTerms, isReplacementReserved } = this.current;
    if (resolutionStatus !== 'accepted' || !resolutionTerms)
      throw new ConflictError('The customer has to accept the offer first.', { reason: 'OFFER_NOT_ACCEPTED' });
    if (resolutionTerms.replacement && !isReplacementReserved)
      throw new ConflictError('The replacement is not set aside for this customer.');
    this.change({ resolutionStatus: 'resolved' });
    return resolutionTerms;
  }

  /** Only received goods that can be sold go back on the shelf, once. */
  restock(lineId: number, now: Date): IReturnLine {
    const line = this.current.lines.find(({ id }) => id === lineId);
    if (!line) throw new NotFoundError('The line of the return was not found.');
    if (this.current.status !== 'RECEIVED')
      throw new ConflictError('The goods have not arrived.', { reason: 'RETURN_NOT_RECEIVED' });
    if (line.condition !== 'new' && line.condition !== 'open_box')
      throw new ConflictError('Damaged goods cannot be sold again.', { reason: 'RETURN_DAMAGED' });
    if (line.restockedAt)
      throw new ConflictError('The goods are back on the shelf already.', { reason: 'ALREADY_RESTOCKED' });
    this.change({
      lines: this.current.lines.map((other) => (other === line ? { ...line, restockedAt: now } : other)),
    });
    return line;
  }

  private assertConfirmed(): void {
    if (!isConfirmed(this.current))
      throw new ConflictError('Confirm the complaint first.', { reason: 'NOT_CONFIRMED' });
  }

  private assertWaiting(): void {
    if (this.current.status !== 'REQUESTED')
      throw new ConflictError('The return was already reviewed.', { reason: 'ALREADY_REVIEWED' });
  }

  private close(status: ReturnStatus, found: Partial<IReturnProps>, adminUserId: number, now: Date): void {
    this.change({ ...found, status, processedAt: now, processedByUserId: adminUserId });
  }

  private change(changes: Partial<IReturnProps>): void {
    this.current = { ...this.current, ...changes };
  }
}
