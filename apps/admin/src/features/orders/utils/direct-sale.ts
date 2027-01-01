import type { operations } from '@mu/api-client';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { referenceError } from '../components/verified-money-form';

type Sale = operations['DirectSaleController_sell_v1']['requestBody']['content']['application/json'];
type QuoteAnswer = operations['CartController_quote_v1']['responses'][200]['content']['application/json'];
export type SaleQuote = Pick<QuoteAnswer, 'lines' | 'subtotalVnd'>;
export type SaleItem = Sale['items'][number];
export type CustomerMatch =
  operations['DirectSaleController_findCustomers_v1']['responses'][200]['content']['application/json'][number];
type PaymentMethod = NonNullable<Sale['payment']>['method'];

export interface ISaleDraft {
  readonly channel: Sale['channel'];
  readonly fulfillment: Sale['fulfillment'];
  /** `null` for somebody without an account. */
  readonly customer: CustomerMatch | null;
  readonly recipientName: string;
  readonly phone: string;
  readonly address: string;
  readonly city: string;
  readonly note: string;
  readonly payment: PaymentMethod | 'UNPAID';
  readonly externalReference: string;
}

export const EMPTY_SALE: ISaleDraft = {
  ...{ channel: 'COUNTER', fulfillment: 'HANDOVER', customer: null, recipientName: '', phone: '', address: '' },
  ...{ city: '', note: '', payment: 'CASH', externalReference: '' },
};

const PHONE = /^\+?[\d\s.-]{8,15}$/;
const STREET_MIN = 4;

export type SaleErrors = Partial<Record<'recipientName' | 'phone' | 'address' | 'city' | 'externalReference', string>>;

/** What is still missing. The server checks all of it again. */
export const saleErrorsOf = (draft: ISaleDraft): SaleErrors => {
  const { fulfillment, recipientName, address, city, payment } = draft;
  const phone = draft.phone.trim();
  const isDelivery = fulfillment === 'DELIVERY';
  const reference = payment === 'UNPAID' ? undefined : referenceError(draft.externalReference);
  return {
    ...(isDelivery && !recipientName.trim() && { recipientName: 'Nhập tên người nhận.' }),
    ...((isDelivery || phone !== '') && !PHONE.test(phone) && { phone: 'Nhập số điện thoại từ 8 đến 15 số.' }),
    ...(isDelivery && address.trim().length < STREET_MIN && { address: 'Nhập địa chỉ giao hàng.' }),
    ...(isDelivery && !city.trim() && { city: 'Nhập tỉnh hoặc thành phố.' }),
    ...(reference !== undefined && { externalReference: reference }),
  };
};

/** What these goods cost now. The benefits of the answer are those of the person signed in, not of the customer. */
export const quoteSale = async (items: SaleItem[]): Promise<SaleQuote> =>
  bodyOf(await shopApi.POST('/api/v1/cart/quote', { body: { items } }));

export const findCustomers = async (q: string): Promise<readonly CustomerMatch[]> =>
  bodyOf(await shopApi.GET('/api/v1/admin/direct-sales/customers', { params: { query: { q } } }));

interface ISaleRequest {
  readonly requestKey: string;
  readonly items: SaleItem[];
  readonly expectedTotalVnd: number;
}

/** Answers with the number of the order. */
export const sellDirectly = async (draft: ISaleDraft, request: ISaleRequest): Promise<number> => {
  const { channel, fulfillment, customer, payment, externalReference, recipientName, phone, address, city } = draft;
  const isDelivery = fulfillment === 'DELIVERY';
  const body: Sale = {
    ...request,
    channel,
    fulfillment,
    customerUserId: customer?.id ?? null,
    recipient: {
      recipientName: recipientName.trim(),
      phone: phone.trim(),
      address: isDelivery ? address.trim() : '',
      city: isDelivery ? city.trim() : '',
    },
    note: draft.note.trim(),
    payment:
      payment === 'UNPAID'
        ? null
        : { method: payment, externalReference: externalReference.trim(), isMoneyVerified: true },
  };
  return bodyOf(await shopApi.POST('/api/v1/admin/direct-sales', { body })).orderId;
};
