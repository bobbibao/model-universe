// What the customer list says, worked out once for the statistics page and its Excel export. Pure arithmetic over the
// report's customer profiles; nothing is fetched here.
import { LOYALTY_REWARDS } from '@/shared/loyalty-rules';
import {
  daysBetween,
  median,
  type AnalyticsReport,
  type CustomerProfile,
  type CustomerSegment,
  type Slice,
} from '@/shared/analytics';

export const SEGMENTS: { id: CustomerSegment; label: string; hint: string }[] = [
  { id: 'new', label: 'Khách mới', hint: 'Mua đơn đầu tiên trong thời gian đã chọn' },
  { id: 'active', label: 'Đang mua', hint: 'Có đơn trong 90 ngày gần nhất' },
  { id: 'atRisk', label: 'Có nguy cơ rời', hint: '91–180 ngày chưa mua lại' },
  { id: 'lapsed', label: 'Lâu không mua', hint: 'Hơn 180 ngày chưa mua lại' },
  { id: 'browsing', label: 'Chưa mua, đang xem', hint: 'Chưa có đơn, có ghé shop trong 30 ngày' },
  { id: 'dormant', label: 'Chưa mua, im lặng', hint: 'Chưa có đơn, hơn 30 ngày không ghé' },
];
export const segmentLabel = (id: CustomerSegment) => SEGMENTS.find((item) => item.id === id)?.label ?? id;

export const TIER_LABELS: Record<string, string> = {
  MEMBER: 'Thành viên',
  BRONZE: 'Đồng',
  SILVER: 'Bạc',
  GOLD: 'Vàng',
  PLATINUM: 'Bạch kim',
  EMERALD: 'Lục bảo',
  DIAMOND: 'Kim cương',
};
export const tierLabel = (tier: string) => TIER_LABELS[tier] ?? tier;

// Lifetime spend bands of buyers, in VND.
const SPEND_BANDS: [number, string][] = [
  [1_000_000, 'Dưới 1 triệu'],
  [3_000_000, '1 – 3 triệu'],
  [5_000_000, '3 – 5 triệu'],
  [10_000_000, '5 – 10 triệu'],
  [20_000_000, '10 – 20 triệu'],
  [Infinity, 'Từ 20 triệu'],
];

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const mean = (values: number[]) => (values.length ? sum(values) / values.length : null);

// Slices in the order of `keys`, empty ones dropped.
function slicesBy<K extends string>(
  items: CustomerProfile[],
  keys: { id: K; label: string }[],
  keyOf: (item: CustomerProfile) => K,
  amountOf: (item: CustomerProfile) => number = (item) => item.spentVnd,
): Slice[] {
  return keys
    .map(({ id, label }) => {
      const group = items.filter((item) => keyOf(item) === id);
      return { label, value: group.length, amountVnd: sum(group.map(amountOf)) };
    })
    .filter((slice) => slice.value > 0);
}

function slicesOf(
  items: CustomerProfile[],
  keyOf: (item: CustomerProfile) => string | null,
  fallback: string,
): Slice[] {
  const groups = new Map<string, CustomerProfile[]>();
  for (const item of items) {
    const key = keyOf(item) || fallback;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.entries()]
    .map(([label, group]) => ({ label, value: group.length, amountVnd: sum(group.map((item) => item.spentVnd)) }))
    .sort((a, b) => b.value - a.value || b.amountVnd - a.amountVnd);
}

// A customer who looked, carted or saved kits in the period without ordering: the warmest people to message.
export const interestScore = (item: CustomerProfile) => item.cartAdds * 3 + item.wishlist * 2 + item.views;

export function deriveCustomers(report: AnalyticsReport) {
  const profiles = report.customers.profiles;
  const buyers = profiles.filter((item) => item.orders > 0);
  const repeat = buyers.filter((item) => item.orders > 1);
  const spent = sum(buyers.map((item) => item.spentVnd));
  const active = profiles.filter((item) => item.visits > 0 || item.views > 0 || item.periodOrders > 0);
  const gaps = repeat
    .filter((item) => item.firstOrderAt && item.lastOrderAt)
    .map((item) => daysBetween(item.firstOrderAt!, item.lastOrderAt!) / (item.orders - 1));
  const toFirst = buyers
    .filter((item) => item.firstOrderAt)
    .map((item) => daysBetween(item.joinedAt, item.firstOrderAt!));

  const interested = profiles
    .filter((item) => item.periodOrders === 0 && (item.views > 0 || item.cartAdds > 0 || item.wishlist > 0))
    .sort((a, b) => interestScore(b) - interestScore(a));
  const slipping = profiles
    .filter((item) => item.segment === 'atRisk' || item.segment === 'lapsed')
    .sort((a, b) => b.spentVnd - a.spentVnd);
  // Enough points for at least the cheapest reward: a reminder brings them back.
  const cheapest = Math.min(...LOYALTY_REWARDS.map((reward) => reward.points));
  const canRedeem = profiles
    .filter((item) => item.pointsAvailable >= cheapest)
    .sort((a, b) => b.pointsAvailable - a.pointsAvailable);

  return {
    accounts: profiles.length,
    buyers: buyers.length,
    repeatBuyers: repeat.length,
    neverBought: profiles.length - buyers.length,
    activeInPeriod: active.length,
    lifetimeSpentVnd: spent,
    clvVnd: buyers.length ? Math.round(spent / buyers.length) : null,
    ordersPerBuyer: buyers.length ? sum(buyers.map((item) => item.orders)) / buyers.length : null,
    daysBetweenOrders: mean(gaps),
    daysToFirstOrder: median(toFirst),
    viewsPerActive: active.length ? sum(active.map((item) => item.views)) / active.length : null,
    withPhone: profiles.filter((item) => item.phone).length,
    segments: slicesBy(profiles, SEGMENTS, (item) => item.segment),
    tiers: slicesBy(
      profiles,
      Object.entries(TIER_LABELS).map(([id, label]) => ({ id, label })),
      (item) => item.tier,
    ),
    spendBands: SPEND_BANDS.map(([limit, label], index) => {
      const floor = index ? SPEND_BANDS[index - 1][0] : 0;
      const group = buyers.filter((item) => item.spentVnd >= floor && item.spentVnd < limit);
      return { label, value: group.length, amountVnd: sum(group.map((item) => item.spentVnd)) };
    }).filter((slice) => slice.value > 0),
    orderCounts: [1, 2, 3, 4]
      .map((n) => {
        const group = buyers.filter((item) => (n === 4 ? item.orders >= 4 : item.orders === n));
        return {
          label: n === 4 ? 'Từ 4 đơn' : `${n} đơn`,
          value: group.length,
          amountVnd: sum(group.map((item) => item.spentVnd)),
        };
      })
      .filter((slice) => slice.value > 0),
    signups: slicesOf(profiles, (item) => (item.signup === 'google' ? 'Google' : 'Email & mật khẩu'), ''),
    genders: slicesOf(
      profiles,
      (item) => (item.gender === 'M' ? 'Nam' : item.gender === 'F' ? 'Nữ' : null),
      'Chưa khai báo',
    ),
    provinces: slicesOf(profiles, (item) => item.province, 'Chưa có địa chỉ').slice(0, 8),
    firstSources: slicesOf(buyers, (item) => item.firstSource, 'direct'),
    interested,
    slipping,
    canRedeem,
  };
}

export type CustomerInsights = ReturnType<typeof deriveCustomers>;
