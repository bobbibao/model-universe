import { expect, it } from 'vitest';
import { MAX_ATTEMPTS, nextAttemptAt } from '#modules/operations/notifications/domain/delivery.policy.js';
import { renderAlert, renderNotice } from '#modules/operations/notifications/application/announcements/notice-email.js';

const SHOP = 'https://shop.example';

it('escapes everything people typed', () => {
  const evil = '<script>alert(1)</script>';
  const html = renderNotice(
    {
      badge: evil,
      title: evil,
      subtitle: evil,
      message: [evil],
      details: [{ label: evil, value: evil }],
      action: { text: evil, url: `${SHOP}/vi` },
      note: evil,
    },
    SHOP,
  );
  expect(html).not.toContain('<script>');
  expect(html).toContain('&lt;script&gt;');
});

it('shows the lines of an alert as rows and text', () => {
  const html = renderAlert('Đơn mới', ['Khách: Lan', 'Kiểm tra và xác nhận đơn.'], `${SHOP}/admin/orders/5`, SHOP);
  expect(html).toMatch(/>Khách<\/td>[^]*>Lan<\/td>/);
  expect(html).toContain('>Kiểm tra và xác nhận đơn.</p>');
  expect(html).toContain(`href="${SHOP}/admin/orders/5"`);
});

const previewOf = (html: string): string => /opacity: 0;">\s*([^]*?)(?:&#847;|<\/div>)/.exec(html)?.[1] ?? '';

it('shows next to the subject what the subject does not say, and leaves out rows that repeat the title', () => {
  const html = renderAlert(
    'Đã giao nhận trực tiếp · MU974',
    ['Mã đơn: MU974', 'Khách hàng: Lan', 'Thu tại chỗ: 642.778 ₫ (tiền mặt)'],
    `${SHOP}/admin/orders/974`,
    SHOP,
  );
  expect(previewOf(html)).toBe('Khách hàng: Lan · Thu tại chỗ: 642.778 ₫ (tiền mặt)');
  expect(html).not.toContain('>Mã đơn</td>');
});

it('tells the important facts first, and knows a subject that differs from the title', () => {
  const notice = {
    ...{ subject: 'Bạn vừa nhận được +16 điểm tích luỹ!', badge: 'Điểm', title: 'Điểm thưởng thành viên' },
    details: [
      { label: 'Điểm thưởng', value: '+16 điểm', isHighlighted: true },
      { label: 'Từ', value: 'Đơn hàng #MU974' },
      { label: 'Tổng điểm', value: '16', isHighlighted: true },
    ],
    action: { text: 'Xem', url: SHOP },
  };
  const html = renderNotice(notice, SHOP);
  expect(previewOf(html)).toBe('Tổng điểm: 16 · Từ: Đơn hàng #MU974');
  expect(html).toContain('>Điểm thưởng</td>');
});

it('takes a number for repeated only when the title has it as a code', () => {
  const html = renderAlert('Hoàn tiền · #3', ['Mã yêu cầu: #3', 'Đơn: #31', 'Số kiện: 3'], SHOP, SHOP);
  expect(previewOf(html)).toBe('Đơn: #31 · Số kiện: 3');
});

it('falls back to the note, and cuts a long preview', () => {
  const notice = { badge: 'B', title: 'Tiêu đề', action: { text: 'Xem', url: SHOP } };
  expect(previewOf(renderNotice({ ...notice, note: 'Ghi chú' }, SHOP))).toBe('Ghi chú');
  expect(previewOf(renderNotice({ ...notice, message: ['a'.repeat(500)] }, SHOP))).toHaveLength(140);
});

it('waits longer after every failed attempt and gives up after the last', () => {
  const now = new Date('2026-12-24T00:00:00Z');
  const waits = Array.from({ length: MAX_ATTEMPTS }, (_, index) => {
    const next = nextAttemptAt(index + 1, now);
    return next && (next.getTime() - now.getTime()) / 60_000;
  });
  expect(waits).toEqual([1, 5, 30, 120, null]);
});
