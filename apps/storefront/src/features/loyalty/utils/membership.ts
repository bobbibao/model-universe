import type { AnswerOf } from '@/lib/api/api-answer';

export type Membership = AnswerOf<'/api/v1/loyalty'>;
export type PointsEntry = Membership['history'][number];
export type WalletItem = Membership['wallet'][number];

export type WalletState = 'issued' | 'expired' | 'reserved' | 'used' | 'requested' | 'fulfilled';

/** Where a reward stands: its voucher, or the parcel of a gift. */
export const walletStateOf = ({ coupon, status }: WalletItem, now: number): WalletState => {
  if (!coupon) return status;
  if (coupon.usedAt !== null) return 'used';
  if (coupon.reservedOrderId !== null) return 'reserved';
  return Date.parse(coupon.expirationDate) <= now ? 'expired' : status;
};

export const textIn = (details: Readonly<Record<string, unknown>>, key: string): string | null => {
  const value = details[key];
  return typeof value === 'string' && value !== '' ? value : null;
};

export const numberIn = (details: Readonly<Record<string, unknown>>, key: string): number | null => {
  const value = details[key];
  return typeof value === 'number' ? value : null;
};
