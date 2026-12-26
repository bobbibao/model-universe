import { describe, expect, it } from 'vitest';
import { settleChoice, topicOfNotice } from '#modules/operations/notifications/domain/notices/notice-topic.policy.js';
import { isPushServiceUrl } from '#modules/operations/notifications/domain/push/push-service.policy.js';

const NOTHING = { hasEmail: false, hasInbox: false, hasPush: false };

describe('what a customer can switch off', () => {
  it.each([
    ...['order_confirmed', 'order_cancelled', 'order_delivered', 'order_shipment_failed', 'refund_update'],
    ...['reservation_deadline', 'pawn_due', 'buyback_need_evidence', 'partner_update', 'a_kind_of_tomorrow'],
  ])('is not %s', (kind) => {
    const topic = topicOfNotice(kind);
    expect(topic).toBe('service');
    expect(settleChoice(topic, NOTHING)).toEqual({ hasEmail: true, hasInbox: true, hasPush: false });
  });

  it('is the way of a parcel, points, vouchers and goods that are back', () => {
    const kinds = ['order_shipment_in_transit', 'loyalty_earned', 'voucher_expiring', 'restock'];
    expect(kinds.map(topicOfNotice)).toEqual(['delivery', 'loyalty', 'voucher', 'restock']);
    expect(settleChoice('voucher', NOTHING)).toEqual(NOTHING);
  });

  it('sends nothing to a browser that the inbox does not have', () => {
    expect(settleChoice('voucher', { hasEmail: true, hasInbox: false, hasPush: true }).hasPush).toBe(false);
  });
});

describe('the address of a browser', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/abc',
    'https://wns2-sg2p.notify.windows.com/w/?token=abc',
  ])('can be %s', (address) => {
    expect(isPushServiceUrl(address)).toBe(true);
  });

  it.each([
    'http://fcm.googleapis.com/abc',
    'https://fcm.googleapis.com:8443/abc',
    'https://me@fcm.googleapis.com/abc',
    'https://fcm.googleapis.com.attacker.example/abc',
    'https://evilpush.apple.com/abc',
    'https://169.254.169.254/latest',
    'https://redis:6379/',
    'nothing',
  ])('cannot be %s', (address) => {
    expect(isPushServiceUrl(address)).toBe(false);
  });
});
