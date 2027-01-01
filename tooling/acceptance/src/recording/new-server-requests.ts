import { randomUUID } from 'node:crypto';
import { type IRequestOptions, type Method } from './api-client.ts';
import { isObject } from './is-object.ts';
import { newServerRoute } from './new-server-routes.ts';

type Body = Readonly<Record<string, unknown>>;

const without = (body: Body, ...names: string[]): Body =>
  Object.fromEntries(Object.entries(body).filter(([name]) => !names.includes(name)));

const refundRequest = ({ bankName, accountNumber, accountHolder, ...rest }: Body): Body => ({
  ...without(rest, 'requestKey'),
  account: { bank: bankName, number: accountNumber, holder: accountHolder },
});
const withPriceInVnd = ({ expectedTotal, ...rest }: Body): Body => ({
  ...rest,
  ...(expectedTotal !== undefined && { expectedTotalVnd: expectedTotal }),
});
const coupon = ({ startDate, expirationDate, requiresClaim, ...rest }: Body): Body => ({
  ...rest,
  startsAt: new Date(String(startDate)).toISOString(),
  expiresAt: new Date(String(expirationDate)).toISOString(),
  isClaimRequired: requiresClaim,
});
const withoutKey = (body: Body): Body => without(body, 'requestKey');

/** Bodies with other names or another shape, by the route of the first shop. */
const BODIES: readonly (readonly [RegExp, (body: Body, path: string) => Body])[] = [
  [/\/(?:orders|reservations)\/\d+\/refund-request$/, refundRequest],
  [/^\/api\/(?:orders|checkout\/sessions|reservations)$/, withPriceInVnd],
  [/^\/api\/(?:buyback|pawn)$/, withoutKey],
  [/^\/api\/admin\/coupons(?:\/\d+)?$/, coupon],
  [/^\/api\/auth\/(?:register|change-password|reset-password)$/, (body) => without(body, 'confirmPassword')],
  [
    /\/stock-adjustment$/,
    ({ expectedStock, newStock, note, reason }, path) => ({
      items: [{ productId: Number(/\d+/.exec(path)?.[0]), expectedStock }],
      correction: { mode: 'set', value: newStock },
      note,
      reason,
    }),
  ],
  [
    /\/commerce\/policies\/\w+\/approve$/,
    ({ version, confirmApproval, ...rest }) => ({ ...rest, expectedVersion: version, isConfirmed: confirmApproval }),
  ],
  [/\/money-operations\/\d+\/decision$/, ({ approved, ...rest }) => ({ ...rest, isApproved: approved })],
  [
    /\/reservations\/\d+\/delivery$/,
    ({ shipping, ...rest }) => ({ ...without(rest, 'deliveryAddress'), recipient: shipping }),
  ],
  [
    /\/returns\/\d+\/resolution\/fulfill$/,
    ({ moneyVerified, handoverVerified, ...rest }) => ({
      ...rest,
      isMoneyVerified: moneyVerified,
      isHandoverVerified: handoverVerified,
    }),
  ],
  [/^\/api\/returns$/, ({ items, ...rest }) => ({ ...rest, lines: items })],
  [
    /\/returns\/\d+\/intake$/,
    ({ items, adminNote, ...rest }) => ({
      ...rest,
      note: adminNote,
      findings: Array.isArray(items)
        ? (items as Body[]).map(({ id, refundAmount, ...item }) => ({
            ...item,
            lineId: id,
            refundAmountVnd: refundAmount,
          }))
        : items,
    }),
  ],
];
/** A request of the first shop as the new server takes it. */
export const newServerRequest = (
  method: Method,
  path: string,
  { body, headers, orderId, couponCode }: IRequestOptions,
) => {
  const route = newServerRoute(method, path, { orderId, couponCode });
  const key = isObject(body) && typeof body.requestKey === 'string' ? body.requestKey : randomUUID();
  const rewrite = isObject(body) && Object.keys(body).length > 0 && BODIES.find(([asked]) => asked.test(path))?.[1];
  return {
    ...route,
    ...(route.method === 'GET' ? {} : { body: rewrite ? rewrite(body, path) : body }),
    // Its forms send a key with every change.
    headers: method === 'GET' ? headers : { 'Idempotency-Key': key, ...headers },
  };
};
