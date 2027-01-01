import { type IMeetingWish, type IRecipient, minimumHoldVnd } from '@mu/domain';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { HOLD_RULE_VERSION, holdDeadline } from './hold-terms.js';

/** As they are stored; `fully_paid` only on holds of earlier rules. */
export const HOLD_STATUSES = [
  'awaiting_payment',
  'holding',
  'fully_paid',
  'PAID_IN_FULL',
  'delivery_requested',
  'fulfilling',
  'completed',
  'expired',
  'cancelled',
  'cancel_requested',
] as const;
export type HoldStatus = (typeof HOLD_STATUSES)[number];
export const DELIVERY_METHODS = ['delivery', 'pickup'] as const;
export type DeliveryMethod = (typeof DELIVERY_METHODS)[number];

export interface IHoldRecipient extends IRecipient {
  readonly note: string | null;
  /** When the customer wants to come to the shop for the goods. `null` with a courier. */
  readonly meeting: IMeetingWish | null;
}

interface IBenefitSnapshot extends Readonly<Record<string, unknown>> {
  readonly voucher?: { readonly couponCode?: string } | null;
}

export interface INewHold {
  readonly customerUserId: number;
  readonly productId: number;
  readonly productName: string;
  readonly imageUrl: string;
  readonly quantity: number;
  readonly unitPriceVnd: number;
  readonly originalMerchandiseVnd: number;
  readonly discountVnd: number;
  /** What the customer pays for the goods, after the voucher. */
  readonly totalVnd: number;
  /** The same request sent twice is one hold. */
  readonly requestKey: string;
  readonly policyVersion: number;
  readonly ruleVersion: string;
  readonly acceptedTerms: Readonly<Record<string, unknown>> | null;
  readonly benefitSnapshot: IBenefitSnapshot | null;
  /** What the voucher itself took off, without the rank benefit. */
  readonly couponBudgetVnd: number;
  /** The hold keeps a use of the voucher. */
  readonly isCouponReserved: boolean;
  /** The product as it was when the customer asked. */
  readonly snapshot: Readonly<Record<string, unknown>>;
}

export interface IHold extends INewHold {
  readonly id: number;
  readonly status: HoldStatus;
  /** Verified money that counts for the hold. */
  readonly paidVnd: number;
  readonly startedAt: Date | null;
  readonly expiresAt: Date | null;
  readonly extensionDays: number;
  /** The goods are taken from the stock for this hold, or for the order it became. */
  readonly isStockHeld: boolean;
  readonly recipient: IHoldRecipient | null;
  readonly deliveryMethod: DeliveryMethod | null;
  readonly orderId: number | null;
  /** The part of the money that moved to the order. */
  readonly depositTransferredVnd: number;
  readonly depositTransferredAt: Date | null;
  /** Money arrived that does not fit; staff compare it with the bank. */
  readonly needsReconciliation: boolean;
  readonly isDisputed: boolean;
  readonly isPaymentReversed: boolean;
  readonly createdAt: Date;
}

const PAYABLE: readonly HoldStatus[] = ['awaiting_payment', 'holding', 'delivery_requested'];
const DELIVERABLE: readonly HoldStatus[] = ['holding', 'fully_paid', 'PAID_IN_FULL', 'delivery_requested'];
const WITH_DEADLINE: readonly HoldStatus[] = ['holding', 'delivery_requested', 'expired', 'cancel_requested'];

/** Goods a customer keeps for some days with a deposit. The caller moves the stock, the voucher and the money. */
export class Hold {
  private constructor(private current: IHold) {}

  static restore(hold: IHold): Hold {
    return new Hold(hold);
  }

  get props(): IHold {
    return this.current;
  }

  get remainingVnd(): number {
    return this.current.totalVnd - this.current.paidVnd;
  }

  get isPaidInFull(): boolean {
    return this.remainingVnd <= 0;
  }

  get couponCode(): string | null {
    return this.current.benefitSnapshot?.voucher?.couponCode ?? null;
  }

  /** Its time is over, whether or not the goods went back to the stock already. */
  isExpired(now: Date): boolean {
    const { expiresAt, status } = this.current;
    return !this.isPaidInFull && expiresAt !== null && now >= expiresAt && WITH_DEADLINE.includes(status);
  }

  /** A hold of earlier rules, under review or past its deadline takes no money. */
  isPayable(now: Date): boolean {
    const { ruleVersion, status } = this.current;
    return ruleVersion === HOLD_RULE_VERSION && !this.isUnderReview && PAYABLE.includes(status) && !this.isExpired(now);
  }

  canTake(amountVnd: number, now: Date): boolean {
    return this.isPayable(now) && amountVnd <= this.remainingVnd;
  }

  /** With this payment the deposit is large enough, so the goods have to be taken now. */
  startsWith(amountVnd: number): boolean {
    const { isStockHeld, paidVnd, totalVnd } = this.current;
    return !isStockHeld && paidVnd + amountVnd >= minimumHoldVnd(totalVnd);
  }

  /** Verified money that fits. `isStockTaken`: the goods were taken for it just now. */
  receive(amountVnd: number, isStockTaken: boolean, now: Date): void {
    if (!this.canTake(amountVnd, now)) throw new ConflictError('The hold cannot take this payment.');
    const { status, totalVnd, extensionDays } = this.current;
    const paidVnd = this.current.paidVnd + amountVnd;
    const isStockHeld = this.current.isStockHeld || isStockTaken;
    const startedAt = this.current.startedAt ?? (isStockTaken ? now : null);
    const isSettled = paidVnd === totalVnd;
    const active = status === 'delivery_requested' ? status : 'holding';
    this.current = {
      ...this.current,
      paidVnd,
      isStockHeld,
      startedAt,
      expiresAt:
        isSettled || !isStockHeld || !startedAt ? null : holdDeadline(startedAt, totalVnd, paidVnd, extensionDays),
      status: isSettled ? 'PAID_IN_FULL' : isStockHeld ? active : 'awaiting_payment',
    };
  }

  /** Money arrived that does not count: nothing else happens to the hold until staff settled it. */
  requireReconciliation(): void {
    this.current = { ...this.current, needsReconciliation: true };
  }

  requestDelivery(deliveryMethod: DeliveryMethod, recipient: IHoldRecipient, now: Date): void {
    if (this.isUnderReview || !this.current.isStockHeld)
      throw new ConflictError('Resolve the payment, stock or ownership review first.', { reason: 'HOLD_UNDER_REVIEW' });
    if (!DELIVERABLE.includes(this.current.status) || this.isExpired(now))
      throw new ConflictError('Delivery can only be requested during an active hold or after full payment.');
    this.current = { ...this.current, status: 'delivery_requested', recipient, deliveryMethod };
  }

  withdrawDeliveryRequest(now: Date): void {
    this.requireNoReview();
    if (this.current.status !== 'delivery_requested')
      throw new ConflictError('No unconfirmed delivery request can be cancelled.');
    const open = this.isExpired(now) ? 'expired' : 'holding';
    this.current = {
      ...this.current,
      status: this.isPaidInFull ? 'PAID_IN_FULL' : open,
      recipient: null,
      deliveryMethod: null,
    };
  }

  /** Who gets the goods; throws while the hold cannot become an order. */
  requireDeliverable(now: Date): IHoldRecipient {
    this.requireNoReview();
    const { status, isStockHeld, recipient, depositTransferredAt } = this.current;
    if (status !== 'delivery_requested' || this.isExpired(now) || !isStockHeld || !recipient)
      throw new ConflictError('The delivery request is not eligible for confirmation.');
    if (depositTransferredAt) throw new ConflictError('The deposit already moved to an order.');
    return recipient;
  }

  /** The order takes over the goods, the money and the voucher. */
  becomeOrder(orderId: number, now: Date): void {
    this.current = {
      ...this.current,
      status: 'fulfilling',
      orderId,
      depositTransferredAt: now,
      depositTransferredVnd: this.current.paidVnd,
      isCouponReserved: false,
    };
  }

  extend(days: number, now: Date): void {
    const { status, ruleVersion, isStockHeld, startedAt, totalVnd, paidVnd } = this.current;
    if (status === 'awaiting_payment')
      throw new ConflictError('The hold has not started yet. Confirm the deposit first.');
    if (this.isPaidInFull) throw new ConflictError('This hold is fully paid, so it needs no extension.');
    const isRunning = isStockHeld && (status === 'holding' || status === 'delivery_requested') && !this.isExpired(now);
    if (ruleVersion !== HOLD_RULE_VERSION || !isRunning || !startedAt)
      throw new ConflictError('Only a running hold can be extended.');
    const extensionDays = this.current.extensionDays + days;
    const expiresAt = holdDeadline(startedAt, totalVnd, paidVnd, extensionDays);
    this.current = { ...this.current, extensionDays, expiresAt };
  }

  /** Throws when the order has to be cancelled instead. */
  requireNoOrder(): void {
    if (this.current.orderId !== null || this.current.status === 'fulfilling' || this.current.status === 'completed')
      throw new ConflictError('Cancel the order of this hold instead.', { reason: 'HOLD_HAS_ORDER' });
  }

  /** The customer paid something, so staff decide what becomes of it. */
  requestCancellation(): void {
    this.requireNoOrder();
    this.current = { ...this.current, status: 'cancel_requested' };
  }

  /** The caller gave the goods and the voucher back. */
  end(status: 'cancelled' | 'expired'): void {
    this.requireNoOrder();
    this.current = { ...this.current, status, isStockHeld: false, isCouponReserved: false };
  }

  dispute(): void {
    this.current = { ...this.current, isDisputed: true };
  }

  resolveDispute(): void {
    this.current = { ...this.current, isDisputed: false };
  }

  /** The bank took money back. A hold without an order ends; the caller gave its goods back. */
  reversePayment(amountVnd: number): void {
    const { paidVnd, orderId } = this.current;
    if (amountVnd > paidVnd) throw new InvalidRequestError('Verify the actual reversed payment.');
    this.current = {
      ...this.current,
      paidVnd: paidVnd - amountVnd,
      isPaymentReversed: true,
      isDisputed: true,
      needsReconciliation: true,
      ...(orderId === null && { isStockHeld: false, status: 'cancelled' }),
    };
  }

  /** Its order ended. A cancelled order gave the goods back itself. Answers `false` when nothing changed. */
  followOrder(status: 'cancelled' | 'completed'): boolean {
    if (this.current.status === status) return false;
    this.current = { ...this.current, status, ...(status === 'cancelled' && { isStockHeld: false }) };
    return true;
  }

  private get isUnderReview(): boolean {
    const { isDisputed, isPaymentReversed } = this.current;
    return isDisputed || isPaymentReversed || this.current.needsReconciliation;
  }

  private requireNoReview(): void {
    if (this.isUnderReview)
      throw new ConflictError('Resolve the dispute or payment review first.', { reason: 'HOLD_UNDER_REVIEW' });
  }
}
