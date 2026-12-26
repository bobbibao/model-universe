import { expect, it } from 'vitest';
import { MAX_ATTEMPTS, nextAttemptAt } from '#modules/operations/notifications/domain/deliveries/delivery.policy.js';
import {
  renderAlert,
  renderNotice,
} from '#modules/operations/notifications/application/announcements/shared/notice-email.js';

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

it('waits longer after every failed attempt and gives up after the last', () => {
  const now = new Date('2026-12-24T00:00:00Z');
  const waits = Array.from({ length: MAX_ATTEMPTS }, (_, index) => {
    const next = nextAttemptAt(index + 1, now);
    return next && (next.getTime() - now.getTime()) / 60_000;
  });
  expect(waits).toEqual([1, 5, 30, 120, null]);
});
