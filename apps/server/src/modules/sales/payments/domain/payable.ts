import { transferMemo } from '@mu/domain';

export type PayableType = 'order' | 'checkout_session' | 'reservation';

/** What a payment is for. Its module registers an `IPayableSource`; payments never imports that module. */
export interface IPayableRef {
  readonly type: PayableType;
  readonly id: number;
}

interface IPayableTypeRules {
  readonly memo: (id: number) => string;
  readonly label: string;
  /** The page the customer returns to; payOS adds its own parameters. */
  readonly returnPath: (id: number, outcome: 'return' | 'cancel') => string;
  readonly maxAttempts: number;
}

const thankYou = (parameter: string) => (id: number, outcome: 'return' | 'cancel') =>
  `thank-you?${parameter}=${id}&payment=${outcome}`;

const PAYABLE_TYPE_RULES = {
  order: { memo: transferMemo, label: 'Đơn hàng', returnPath: thankYou('orderId'), maxAttempts: 50 },
  checkout_session: {
    memo: (id) => `MUC${id}`,
    label: 'Thanh toán',
    returnPath: thankYou('session'),
    maxAttempts: 99,
  },
  reservation: {
    memo: (id) => `H${id}`,
    label: 'Cọc giữ hàng',
    returnPath: (id) => `reservations?hold=${id}`,
    maxAttempts: 99,
  },
} as const satisfies Record<PayableType, IPayableTypeRules>;

/** Banks show at most 9 characters for an account that is not linked to payOS. */
export const paymentMemo = ({ type, id }: IPayableRef): string => PAYABLE_TYPE_RULES[type].memo(id).slice(0, 9);

export const paymentLabel = (payable: IPayableRef): string =>
  `${PAYABLE_TYPE_RULES[payable.type].label} ${paymentMemo(payable)}`;

export const maxPaymentAttempts = ({ type }: IPayableRef): number => PAYABLE_TYPE_RULES[type].maxAttempts;

export type Locale = 'vi' | 'en';

export const returnPath = ({ type, id }: IPayableRef, locale: Locale, outcome: 'return' | 'cancel'): string =>
  `/${locale}/${PAYABLE_TYPE_RULES[type].returnPath(id, outcome)}`;

export interface IBuyer {
  readonly name: string;
  readonly phone: string;
  readonly email: string | null;
}

/** The facts the payment rules need about an order or a checkout session. Its own module decides them. */
export interface IPayableSnapshot {
  /** `null` for a sale without an account, which is never paid online. */
  readonly ownerUserId: number | null;
  readonly totalVnd: number;
  /** Verified upfront money so far. */
  readonly prepaidVnd: number;
  /** The deposit or the full amount, as the customer chose. */
  readonly upfrontDueVnd: number;
  /** It has a payment plan and is neither shipped nor cancelled. */
  readonly isOpen: boolean;
  /** Cancelled: the upfront money goes back to the customer. */
  readonly isCancelled: boolean;
  /** The part the shop keeps after a cancellation, approved by a person; 0 without one. */
  readonly cancellationFeeVnd: number;
  /** The carrier already knows how much cash to collect. */
  readonly hasWaybill: boolean;
  /** Delivered, and the cash on delivery is not confirmed yet. */
  readonly awaitsCollection: boolean;
  readonly paymentDueAt: Date;
  /** `null` when the module does not know the contact. */
  readonly buyer: IBuyer | null;
}
