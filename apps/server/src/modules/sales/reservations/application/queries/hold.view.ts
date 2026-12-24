import { minimumHoldVnd } from '@mu/domain';
import { omit } from '#common/domain/omit.js';
import type { Hold, IHold } from '../../domain/hold.entity.js';
import { depositBalanceVnd, type IHoldPayment, sumOf } from '../../domain/hold-ledger.js';
import type { IHoldEvent } from '../ports/hold.repository.interface.js';
import type { IAccountContact } from '../../../../customers/identity/index.js';

export interface IHoldView extends Omit<IHold, 'requestKey' | 'couponBudgetVnd' | 'isCouponReserved'> {
  /** `HOLD_ACTIVE`: the goods are held. */
  readonly paymentState: 'NOT_ACTIVATED' | 'HOLD_ACTIVE' | 'PAID_IN_FULL';
  readonly couponCode: string | null;
  readonly remainingVnd: number;
  /** The smallest deposit that holds the goods. */
  readonly minimumInitialVnd: number;
}

type ICustomer = Pick<IAccountContact, 'name' | 'email' | 'phone'>;

/** Of the customer of a hold, only what staff need to reach them. */
export const toHoldCustomer = (contact: IAccountContact | undefined): ICustomer | null =>
  contact ? { name: contact.name, email: contact.email, phone: contact.phone } : null;

export interface IAdminHoldView extends IHoldView {
  readonly customer: ICustomer | null;
}

export type HoldEventView = Pick<IHoldEvent, 'id' | 'action' | 'createdAt'> & { readonly reason: string | null };

export interface IHoldMoneyView {
  /** Verified money that does not count for the hold. */
  readonly unallocatedVnd: number;
  readonly refundedVnd: number;
  readonly forfeitedVnd: number;
  /** The customer's money nobody decided about yet. */
  readonly unresolvedDepositVnd: number;
}

/** Without what the shop earns on a voucher. A hold past its deadline shows as expired before the job ended it. */
export const toHoldView = (hold: Hold, now: Date): IHoldView => {
  const facts = omit(hold.props, 'requestKey', 'couponBudgetVnd', 'isCouponReserved');
  return {
    ...facts,
    benefitSnapshot: facts.benefitSnapshot && omit(facts.benefitSnapshot, 'internal'),
    status: hold.isExpired(now) ? 'expired' : facts.status,
    paymentState: hold.isPaidInFull ? 'PAID_IN_FULL' : facts.isStockHeld ? 'HOLD_ACTIVE' : 'NOT_ACTIVATED',
    couponCode: hold.couponCode,
    remainingVnd: hold.remainingVnd,
    minimumInitialVnd: minimumHoldVnd(facts.totalVnd),
  };
};

export const toHoldMoney = ({ props }: Hold, payments: readonly IHoldPayment[]): IHoldMoneyView => {
  const unallocatedVnd = sumOf(payments, 'unallocated_receipt');
  const isEnded = props.status === 'cancelled' || props.status === 'expired';
  return {
    unallocatedVnd,
    refundedVnd: sumOf(payments, 'refund'),
    forfeitedVnd: sumOf(payments, 'forfeit'),
    unresolvedDepositVnd: isEnded ? depositBalanceVnd(props, payments) : unallocatedVnd,
  };
};
