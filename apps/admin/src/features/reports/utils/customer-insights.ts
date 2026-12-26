import { MEMBER_TIERS } from '@mu/domain';
import { tierText } from '../../pricing/utils/price';
import { type Customer, type Slice, sourceText } from './statistics';

const DAY_MS = 86_400_000;
const MILLION = 1_000_000;
const SPENT_BANDS: readonly (readonly [below: number, label: string])[] = [
  [MILLION, 'Dưới 1 triệu'],
  [3 * MILLION, '1 đến 3 triệu'],
  [5 * MILLION, '3 đến 5 triệu'],
  [10 * MILLION, '5 đến 10 triệu'],
  [20 * MILLION, '10 đến 20 triệu'],
  [Infinity, 'Từ 20 triệu'],
];
const MANY_ORDERS = 4;
const MAX_PROVINCES = 8;

const spentBy = (customers: readonly Customer[]): number => customers.reduce((sum, { spentVnd }) => sum + spentVnd, 0);

const sliceOf = (label: string, members: readonly Customer[]): Slice => ({
  ...{ label, count: members.length, amountVnd: spentBy(members) },
});
type LabelOf = (customer: Customer) => string;
const groupsOf = (customers: readonly Customer[], labelOf: LabelOf): ReadonlyMap<string, readonly Customer[]> => {
  const groups = new Map<string, Customer[]>();
  for (const customer of customers) {
    const label = labelOf(customer);
    const members = groups.get(label);
    if (members) members.push(customer);
    else groups.set(label, [customer]);
  }
  return groups;
};
/** In the order given, without the empty ones. */
const slicesIn = (labels: readonly string[], customers: readonly Customer[], labelOf: LabelOf): Slice[] => {
  const groups = groupsOf(customers, labelOf);
  return labels.flatMap((label) => {
    const members = groups.get(label);
    return members ? [sliceOf(label, members)] : [];
  });
};
/** The largest first. */
const slicesBy = (customers: readonly Customer[], labelOf: LabelOf): Slice[] =>
  [...groupsOf(customers, labelOf)]
    .map(([label, members]) => sliceOf(label, members))
    .toSorted((one, other) => other.count - one.count);

const averageOf = (values: readonly number[]): number | null =>
  values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;
const medianOf = (values: readonly number[]): number | null => {
  const sorted = values.toSorted((one, other) => one - other);
  return averageOf(sorted.slice(Math.ceil(sorted.length / 2) - 1, Math.floor(sorted.length / 2) + 1));
};
const daysFrom = (from: string, to: string): number => Math.max(0, (Date.parse(to) - Date.parse(from)) / DAY_MS);

const GENDERS = { M: 'Nam', F: 'Nữ' };
const SIGNUPS = { google: 'Google', email: 'Email và mật khẩu' };
const orderCountText = (orders: number): string => (orders >= MANY_ORDERS ? `Từ ${MANY_ORDERS} đơn` : `${orders} đơn`);
const spentText = ({ spentVnd }: Customer): string => SPENT_BANDS.find(([below]) => spentVnd < below)?.[1] ?? '';

/** Somebody with the goods in the bag is closer to an order than somebody who only looked. */
const interestOf = ({ cartAdds, wishes, productViews }: Customer): number => cartAdds * 3 + wishes * 2 + productViews;

/** Who the customers are and whom to write to, all from the one list of the report. */
export const readCustomers = (customers: readonly Customer[]) => {
  const buyers = customers.filter(({ orders }) => orders > 0);
  const repeatBuyers = buyers.filter(({ orders }) => orders > 1);
  const active = customers.filter(
    ({ visits, productViews, periodOrders }) => visits > 0 || productViews > 0 || periodOrders > 0,
  );
  return {
    ...{ buyers, repeatBuyers, activeCount: active.length },
    spentPerBuyerVnd: buyers.length === 0 ? null : Math.round(spentBy(buyers) / buyers.length),
    ordersPerBuyer: averageOf(buyers.map(({ orders }) => orders)),
    daysBetweenOrders: averageOf(
      repeatBuyers.flatMap(({ firstOrderAt, lastOrderAt, orders }) =>
        firstOrderAt && lastOrderAt ? [daysFrom(firstOrderAt, lastOrderAt) / (orders - 1)] : [],
      ),
    ),
    daysToFirstOrder: medianOf(
      buyers.flatMap(({ joinedAt, firstOrderAt }) => (firstOrderAt ? [daysFrom(joinedAt, firstOrderAt)] : [])),
    ),
    pointsHeld: customers.reduce((sum, { pointsAvailable }) => sum + pointsAvailable, 0),
    phoneCount: customers.filter(({ phone }) => phone !== null).length,
    /** Looked, saved or put into the bag in the period, and ordered nothing. */
    interested: customers
      .filter((customer) => customer.periodOrders === 0 && interestOf(customer) > 0)
      .toSorted((one, other) => interestOf(other) - interestOf(one)),
    slipping: customers
      .filter(({ segment }) => segment === 'at_risk' || segment === 'lapsed')
      .toSorted((one, other) => other.spentVnd - one.spentVnd),
    mostPoints: customers
      .filter(({ pointsAvailable }) => pointsAvailable > 0)
      .toSorted((one, other) => other.pointsAvailable - one.pointsAvailable),
    biggestInPeriod: customers
      .filter(({ periodOrders }) => periodOrders > 0)
      .toSorted((one, other) => other.periodSpentVnd - one.periodSpentVnd),
    tiers: slicesIn(
      MEMBER_TIERS.map(({ name }) => tierText(name)),
      customers,
      ({ tier }) => tierText(tier),
    ),
    spentBands: slicesIn(
      SPENT_BANDS.map(([, label]) => label),
      buyers,
      spentText,
    ),
    orderCounts: slicesIn([1, 2, 3, MANY_ORDERS].map(orderCountText), buyers, ({ orders }) => orderCountText(orders)),
    signups: slicesBy(customers, ({ signup }) => SIGNUPS[signup]),
    genders: slicesBy(customers, ({ gender }) => (gender === null ? 'Chưa khai báo' : GENDERS[gender])),
    provinces: slicesBy(customers, ({ province }) => province ?? 'Chưa có địa chỉ').slice(0, MAX_PROVINCES),
    firstSources: slicesBy(buyers, ({ firstSource }) => sourceText(firstSource ?? 'direct')),
  };
};
export type CustomerInsights = ReturnType<typeof readCustomers>;
