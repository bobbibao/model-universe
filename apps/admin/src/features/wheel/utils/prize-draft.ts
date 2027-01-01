import type { PrizeKind, WheelPrize, WheelPrizeTerms } from './wheel';

/** What the form shows; `null` for a number nobody typed yet. The numbers of another kind stay while the form is open. */
export interface IPrizeDraft {
  readonly label: string;
  readonly kind: PrizeKind;
  readonly weight: number | null;
  readonly points: number | null;
  readonly percent: number | null;
  readonly validDays: number | null;
  readonly maxDiscountVnd: number | null;
  readonly maxShippingVnd: number | null;
  readonly minOrderVnd: number | null;
  readonly isActive: boolean;
}

export const RANGES = {
  weight: { min: 1, max: 10_000 },
  points: { min: 1, max: 500 },
  percent: { min: 1, max: 25 },
  validDays: { min: 1, max: 90 },
} as const;
const MAX_DISCOUNT_VND = 500_000;
const MAX_SHIPPING_VND = 100_000;
export const LABEL_MAX = 40;

export const newDraft = (): IPrizeDraft => ({
  ...{ label: '+10 điểm', kind: 'points', weight: 50, points: 10, percent: 5, validDays: 7 },
  ...{ maxDiscountVnd: 50_000, maxShippingVnd: 30_000, minOrderVnd: 500_000, isActive: true },
});

export const draftOf = ({ label, weight, prize, validDays, isActive }: WheelPrize): IPrizeDraft => {
  const { kind, ...terms } = prize;
  const shared = { ...newDraft(), ...terms, label, kind, weight, validDays, isActive };
  return shared.minOrderVnd === 0 ? { ...shared, minOrderVnd: null } : shared;
};

/** The name that says what the prize is. */
const suggestedLabel = ({ kind, points, percent, maxShippingVnd }: IPrizeDraft): string => {
  if (kind === 'points') return `+${(points ?? 0).toLocaleString('vi-VN')} điểm`;
  if (kind === 'voucher') return `Giảm ${percent ?? 0}%`;
  if (kind === 'freeship') return `Freeship ${((maxShippingVnd ?? 0) / 1000).toLocaleString('vi-VN')}K`;
  return 'Chúc may mắn';
};

/** The name follows the prize until somebody writes an own one, so that it never promises an old number. */
export const changed = (draft: IPrizeDraft, change: Partial<IPrizeDraft>): IPrizeDraft => {
  const next = { ...draft, ...change };
  const isFollowing = change.label === undefined && draft.label === suggestedLabel(draft);
  return isFollowing ? { ...next, label: suggestedLabel(next) } : next;
};

const amountError = (amountVnd: number | null, max: number): string | undefined =>
  amountVnd !== null && amountVnd >= 1 && amountVnd <= max
    ? undefined
    : `Nhập số tiền từ 1 đến ${max.toLocaleString('vi-VN')} ₫.`;

const rangeError = (key: keyof typeof RANGES, value: number | null): string | undefined => {
  const { min, max } = RANGES[key];
  return value !== null && value >= min && value <= max ? undefined : `Từ ${min} đến ${max.toLocaleString('vi-VN')}.`;
};

/** What is still wrong. The server checks all of it again. */
export const prizeErrorsOf = (draft: IPrizeDraft) => {
  const { kind } = draft;
  const isVoucher = kind === 'voucher' || kind === 'freeship';
  return {
    label: draft.label.trim() ? undefined : 'Nhập tên giải.',
    weight: rangeError('weight', draft.weight),
    points: kind === 'points' ? rangeError('points', draft.points) : undefined,
    percent: kind === 'voucher' ? rangeError('percent', draft.percent) : undefined,
    maxDiscountVnd: kind === 'voucher' ? amountError(draft.maxDiscountVnd, MAX_DISCOUNT_VND) : undefined,
    maxShippingVnd: kind === 'freeship' ? amountError(draft.maxShippingVnd, MAX_SHIPPING_VND) : undefined,
    validDays: isVoucher ? rangeError('validDays', draft.validDays) : undefined,
  };
};

const prizeOf = (draft: IPrizeDraft): WheelPrizeTerms['prize'] => {
  const minOrderVnd = draft.minOrderVnd ?? 0;
  if (draft.kind === 'points') return { kind: 'points', points: draft.points ?? 0 };
  if (draft.kind === 'voucher')
    return { kind: 'voucher', percent: draft.percent ?? 0, maxDiscountVnd: draft.maxDiscountVnd ?? 0, minOrderVnd };
  if (draft.kind === 'freeship') return { kind: 'freeship', maxShippingVnd: draft.maxShippingVnd ?? 0, minOrderVnd };
  return { kind: 'none' };
};

/** A draft without errors as the server takes it. */
export const termsOf = (draft: IPrizeDraft): WheelPrizeTerms => ({
  label: draft.label.trim(),
  weight: draft.weight ?? 0,
  prize: prizeOf(draft),
  validDays: draft.kind === 'voucher' || draft.kind === 'freeship' ? (draft.validDays ?? 0) : 7,
  isActive: draft.isActive,
});
