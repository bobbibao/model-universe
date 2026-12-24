import { isObject } from './is-object.ts';

/** Amounts are whole VND everywhere, and their names say so. */
const RENAMED: Readonly<Record<string, string>> = {
  subtotal: 'subtotalVnd',
  discount: 'discountVnd',
  shippingFee: 'shippingFeeVnd',
  total: 'totalVnd',
  unitPrice: 'unitPriceVnd',
  refundToSource: 'isRefundedToSource',
  prepayments: 'transfers',
};
/** Columns nobody shows: always the same, worked out from another field, or for the server alone. */
const LEFT_OUT = [
  ...['paymentMethod', 'paymentPurpose', 'tax', 'pointsUsed', 'provinceId', 'wardId'],
  ...['checkoutKey', 'checkoutDigest', 'directSaleKey'],
  ...['utmSource', 'utmMedium', 'utmCampaign', 'utmContent', 'utmTerm', 'clickId', 'clickIdType', 'landingPath'],
];
const LINE_LEFT_OUT = ['orderId', 'createdAt', 'updatedAt'];
/** Who handled the order, and how the shop calculated its delivery. */
const FOR_STAFF_ONLY = ['createdByUserId', 'confirmedByUserId', 'shippingQuote'];

const rewrite = (value: object, leftOut: readonly string[], isForStaff: boolean): object =>
  Object.fromEntries(
    Object.entries(value)
      .filter(([name]) => !leftOut.includes(name))
      .map(([name, item]) => [RENAMED[name] ?? name, orderAnswer(item, isForStaff)]),
  );

/** Every order inside an answer, with the names of the new server. */
export const orderAnswer = (value: unknown, isForStaff: boolean): unknown => {
  if (Array.isArray(value)) return value.map((item) => orderAnswer(item, isForStaff));
  if (!isObject(value)) return value;
  if ('unitPrice' in value && 'modelSnapshot' in value) return rewrite(value, LINE_LEFT_OUT, isForStaff);
  if ('subtotal' in value && 'upfrontDueVnd' in value && 'recipientName' in value)
    return rewrite(value, isForStaff ? LEFT_OUT : [...LEFT_OUT, ...FOR_STAFF_ONLY], isForStaff);
  return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, orderAnswer(item, isForStaff)]));
};
