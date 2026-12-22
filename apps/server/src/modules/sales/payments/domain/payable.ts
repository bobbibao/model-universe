import { transferMemo } from '@mu/domain';

export type PayableType = 'order' | 'checkout_session';

/** What a payment is for. Its module registers an `IPayableSource`; payments never imports that module. */
export interface IPayableRef {
  readonly type: PayableType;
  readonly id: number;
}

interface IPayableTypeRules {
  readonly memo: (id: number) => string;
  readonly label: string;
  /** Query parameter of the thank-you page the customer returns to. */
  readonly returnParameter: string;
  readonly maxAttempts: number;
}

const PAYABLE_TYPE_RULES = {
  order: { memo: transferMemo, label: 'Đơn hàng', returnParameter: 'orderId', maxAttempts: 50 },
  checkout_session: { memo: (id) => `MUC${id}`, label: 'Thanh toán', returnParameter: 'session', maxAttempts: 99 },
} as const satisfies Record<PayableType, IPayableTypeRules>;

/** Banks show at most 9 characters for an account that is not linked to payOS. */
export const paymentMemo = ({ type, id }: IPayableRef): string => PAYABLE_TYPE_RULES[type].memo(id).slice(0, 9);

export const paymentLabel = (payable: IPayableRef): string =>
  `${PAYABLE_TYPE_RULES[payable.type].label} ${paymentMemo(payable)}`;

export const maxPaymentAttempts = ({ type }: IPayableRef): number => PAYABLE_TYPE_RULES[type].maxAttempts;

export type Locale = 'vi' | 'en';

export const returnPath = ({ type, id }: IPayableRef, locale: Locale, outcome: 'return' | 'cancel'): string =>
  `/${locale}/thank-you?${PAYABLE_TYPE_RULES[type].returnParameter}=${id}&payment=${outcome}`;
