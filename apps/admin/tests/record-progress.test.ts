import { describe, expect, it } from 'vitest';
import type { IProgressStep } from '../src/components/display/progress';
import type { Buyback } from '../src/features/buyback/utils/buyback';
import { buybackStepsOf } from '../src/features/buyback/utils/buyback-progress';
import type { Hold } from '../src/features/holds/utils/hold';
import { holdStepsOf } from '../src/features/holds/utils/hold-progress';
import type { Pawn } from '../src/features/pawn/utils/pawn';
import { pawnStepsOf } from '../src/features/pawn/utils/pawn-progress';

const AT = '2026-12-24T02:00:00.000Z';
/** The steps as one line: what is done, then `>` and what is not. */
const lineOf = (steps: readonly IProgressStep[]): string => {
  const lastDone = steps.findLastIndex(({ isDone }) => isDone);
  const labels = steps.map(({ label }) => label);
  return `${labels.slice(0, lastDone + 1).join(', ')} > ${labels.slice(lastDone + 1).join(', ')}`;
};

describe('the way of a record', () => {
  it.each([
    ['submitted', 'Khách gửi > Báo giá sơ bộ, Kiểm hàng, Chốt giá, Thanh toán'],
    ['inspecting', 'Khách gửi, Báo giá sơ bộ > Kiểm hàng, Chốt giá, Thanh toán'],
    ['awaiting_payout', 'Khách gửi, Báo giá sơ bộ, Kiểm hàng, Chốt giá > Thanh toán'],
    ['completed', 'Khách gửi, Báo giá sơ bộ, Kiểm hàng, Chốt giá, Thanh toán > '],
    ['returning', 'Khách gửi > Hoàn trả cho khách'],
    ['cancelled', 'Khách gửi, Đã hủy > '],
  ] satisfies [Buyback['status'], string][])('of a model the shop buys: %s', (status, line) => {
    expect(lineOf(buybackStepsOf({ status, createdAt: AT } as Buyback))).toBe(line);
  });

  it.each([
    ['submitted', null, 'Gửi hồ sơ > Khách đồng ý, Ký hợp đồng, Giải ngân, Trả tài sản'],
    ['in_custody', null, 'Gửi hồ sơ, Khách đồng ý, Ký hợp đồng > Giải ngân, Trả tài sản'],
    ['OVERDUE_REVIEW', AT, 'Gửi hồ sơ, Khách đồng ý, Ký hợp đồng, Giải ngân > Trả tài sản'],
    ['returned', AT, 'Gửi hồ sơ, Khách đồng ý, Ký hợp đồng, Giải ngân, Trả tài sản > '],
    ['disposed', AT, 'Gửi hồ sơ, Giải ngân, Đã thanh lý > '],
    ['cancelled', null, 'Gửi hồ sơ, Đã hủy > '],
  ] satisfies [Pawn['status'], string | null, string][])('of a pledge: %s', (status, disbursedAt, line) => {
    expect(lineOf(pawnStepsOf({ status, createdAt: AT, disbursedAt } as Pawn))).toBe(line);
  });

  it.each([
    [{ status: 'awaiting_payment', startedAt: null }, 'Yêu cầu giữ > Bắt đầu giữ, Trả đủ tiền, Nhận hàng'],
    [{ status: 'holding' }, 'Yêu cầu giữ, Bắt đầu giữ > Trả đủ tiền, Nhận hàng'],
    [{ status: 'PAID_IN_FULL', remainingVnd: 0 }, 'Yêu cầu giữ, Bắt đầu giữ, Trả đủ tiền > Nhận hàng'],
    [{ status: 'expired' }, 'Yêu cầu giữ, Bắt đầu giữ, Hết hạn > '],
    [{ status: 'cancelled', startedAt: null }, 'Yêu cầu giữ, Đã hủy > '],
  ] satisfies [Partial<Hold>, string][])('of something kept for a customer (%#)', (values, line) => {
    const hold = { createdAt: AT, startedAt: AT, expiresAt: AT, remainingVnd: 100_000, ...values } as Hold;
    expect(lineOf(holdStepsOf(hold))).toBe(line);
  });
});
