import type { operations } from '@mu/api-client';
import { formatVnd } from '@mu/ui';
import { assertDone, bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import type { IPeriod } from '../../../lib/dates/period';

export type WheelPrize =
  operations['AdminWheelController_list_v1']['responses'][200]['content']['application/json'][number];
export type WheelPrizeTerms = Omit<WheelPrize, 'id'>;
export type PrizeKind = WheelPrize['prize']['kind'];
export type WheelStatistics =
  operations['AdminWheelController_statistics_v1']['responses'][200]['content']['application/json'];

/** As many as the server lets on the wheel at once. */
export const MAX_ON_WHEEL = 12;

export const KIND_LABELS: Readonly<Record<PrizeKind, string>> = {
  points: 'Điểm thưởng',
  voucher: 'Mã giảm giá',
  freeship: 'Miễn phí vận chuyển',
  none: 'Không trúng',
};

export const loadWheel = async (period: IPeriod) => {
  const [prizes, statistics] = await Promise.all([
    shopApi.GET('/api/v1/admin/wheel/prizes').then(bodyOf),
    shopApi.GET('/api/v1/admin/wheel/statistics', { params: { query: period } }).then(bodyOf),
  ]);
  return { prizes, statistics };
};

export const savePrize = async (prizeId: number | undefined, body: WheelPrizeTerms): Promise<void> => {
  bodyOf(
    prizeId === undefined
      ? await shopApi.POST('/api/v1/admin/wheel/prizes', { body })
      : await shopApi.PUT('/api/v1/admin/wheel/prizes/{prizeId}', { params: { path: { prizeId } }, body }),
  );
};

export const removePrize = async (prizeId: number): Promise<void> => {
  assertDone(await shopApi.DELETE('/api/v1/admin/wheel/prizes/{prizeId}', { params: { path: { prizeId } } }));
};

type Weighted = Pick<WheelPrize, 'weight' | 'isActive'>;

export const onWheel = <T extends Weighted>(prizes: readonly T[]): T[] => prizes.filter(({ isActive }) => isActive);

/** The chance of a prize among those on the wheel, from 0 to 1. */
export const chanceOf = ({ weight, isActive }: Weighted, prizes: readonly Weighted[]): number => {
  const total = onWheel(prizes).reduce((sum, prize) => sum + prize.weight, 0);
  return isActive && total > 0 ? weight / total : 0;
};

export const shareText = (share: number): string =>
  `${(share * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`;

/** What the winner gets, in one line. */
export const prizeText = ({ prize, validDays }: Pick<WheelPrize, 'prize' | 'validDays'>): string => {
  if (prize.kind === 'none') return 'Không có quà';
  if (prize.kind === 'points') return `Cộng ${prize.points.toLocaleString('vi-VN')} điểm`;
  const benefit =
    prize.kind === 'voucher'
      ? `Giảm ${prize.percent}%, tối đa ${formatVnd(prize.maxDiscountVnd)}`
      : `Giảm phí giao tới ${formatVnd(prize.maxShippingVnd)}`;
  const order = prize.minOrderVnd > 0 ? ` · Đơn từ ${formatVnd(prize.minOrderVnd)}` : '';
  return `${benefit}${order} · Dùng trong ${validDays} ngày`;
};

/** What one spin gives on average: points, and at most this much money if every voucher is used in full. */
export const averageOf = (prizes: readonly WheelPrize[]) => {
  let points = 0;
  let mostVnd = 0;
  for (const wheelPrize of onWheel(prizes)) {
    const chance = chanceOf(wheelPrize, prizes);
    const { prize } = wheelPrize;
    if (prize.kind === 'points') points += chance * prize.points;
    if (prize.kind === 'voucher') mostVnd += chance * prize.maxDiscountVnd;
    if (prize.kind === 'freeship') mostVnd += chance * prize.maxShippingVnd;
  }
  return { points, mostVnd: Math.round(mostVnd) };
};

/** The sums over all prizes of the period. */
export const totalsOf = ({ prizes }: Pick<WheelStatistics, 'prizes'>) => {
  const sumOf = (key: 'wins' | 'points' | 'vouchers' | 'usedVouchers' | 'discountVnd' | 'revenueVnd') =>
    prizes.reduce((sum, prize) => sum + prize[key], 0);
  return {
    ...{ spins: sumOf('wins'), points: sumOf('points'), vouchers: sumOf('vouchers') },
    ...{ usedVouchers: sumOf('usedVouchers'), discountVnd: sumOf('discountVnd'), revenueVnd: sumOf('revenueVnd') },
  };
};
