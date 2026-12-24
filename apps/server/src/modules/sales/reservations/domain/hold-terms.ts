/** The rules a customer accepts. A hold of another version is only read, and staff settle it. */
export const HOLD_RULE_VERSION = 'hold-deposit-2026-10-28';
/** What the customer accepts, word for word; it is kept with the hold. */
export const HOLD_TERMS =
  'Cọc giữ hàng tính trên tiền hàng sau ưu đãi hợp lệ, không gồm phí giao/COD chưa chốt. Dưới 20% chưa kích hoạt; 20–dưới 40%: 10 ngày; 40–dưới 50%: 15 ngày; 50–dưới 60%: 25 ngày; 60–dưới 70%: 30 ngày; 70–dưới 100%: 45 ngày; đúng 100%: đã trả đủ. Chỉ bắt đầu khi tiền hợp lệ và tồn kho đã được đặt giữ thành công; mỗi ngày là 24 giờ. Cọc thêm vượt mốc tính hạn từ lúc bắt đầu ban đầu, trong cùng mốc không đổi hạn. Tiền đến sau hạn, vượt tiền hàng hoặc khi hết tồn được đối soát, không tự kích hoạt lại. Hủy, sai SKU, shop không giao hoặc tranh chấp cần duyệt; không tự tịch thu cọc. Hoàn tiền chỉ hoàn tất khi ngân hàng xác nhận. Cọc chuyển vào đơn mua tối đa một lần; phí vận chuyển chốt riêng.';

export const DAY_MS = 86_400_000;
export const MAX_HOLD_QUANTITY = 100;
export const MAX_EXTENSION_DAYS = 365;

const MINIMUM_PERCENT = 20;
/** The days a paid share buys, the largest share first. Everything paid has no deadline. */
const TIERS = [
  { fromPercent: 70, days: 45 },
  { fromPercent: 60, days: 30 },
  { fromPercent: 50, days: 25 },
  { fromPercent: 40, days: 15 },
  { fromPercent: MINIMUM_PERCENT, days: 10 },
] as const;

export const HOLD_DAYS: readonly number[] = TIERS.map(({ days }) => days).toReversed();

/** The smallest deposit that holds the goods: a fifth, rounded up to a whole VND. */
export const minimumHoldVnd = (totalVnd: number): number => Math.ceil((totalVnd * MINIMUM_PERCENT) / 100);

/** Whole numbers are compared, never a rounded percentage. 0: nothing is held yet, or everything is paid. */
export const holdDays = (totalVnd: number, paidVnd: number): number => {
  const isValid = [totalVnd, paidVnd].every(Number.isSafeInteger) && totalVnd > 0 && paidVnd >= 0;
  if (!isValid || paidVnd > totalVnd) throw new RangeError('Invalid amount of a hold.');
  if (paidVnd === totalVnd) return 0;
  return TIERS.find(({ fromPercent }) => paidVnd * 100 >= totalVnd * fromPercent)?.days ?? 0;
};

/** Always counted from the first day; a day has 24 hours. */
export const holdDeadline = (startedAt: Date, totalVnd: number, paidVnd: number, extensionDays: number): Date => {
  const days = holdDays(totalVnd, paidVnd);
  if (days === 0) throw new RangeError('This hold has no deadline.');
  return new Date(startedAt.getTime() + (days + extensionDays) * DAY_MS);
};
