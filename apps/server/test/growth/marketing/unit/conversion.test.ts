import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { conversionEvent, type IPurchase } from '#modules/growth/marketing/domain/conversions/conversion.js';

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');
const purchase = (values: Partial<IPurchase> = {}): IPurchase => ({
  ...{ orderId: 7, placedAt: new Date('2026-12-24T18:30:05Z'), totalVnd: 1_230_000, clickId: null, clickIdType: null },
  buyer: { email: ' An@Example.com ', phone: '0912 345 678' },
  lines: [{ productId: 3, quantity: 2, unitPriceVnd: 600_000 }],
  ...values,
});
const EMAIL = sha256('an@example.com');
const PHONE = sha256('84912345678');

describe('what a platform hears of a purchase', () => {
  it('names the buyer only in hashes', () => {
    expect(conversionEvent('meta', purchase())).toEqual({
      ...{ event_name: 'Purchase', event_id: '7', action_source: 'website', event_time: 1_798_137_005 },
      user_data: { em: [EMAIL], ph: [PHONE] },
      custom_data: {
        ...{ currency: 'VND', value: 1_230_000, content_ids: ['3'], content_type: 'product', num_items: 2 },
      },
    });
    const tiktok = conversionEvent('tiktok', purchase());
    expect(tiktok).toMatchObject({ event: 'CompletePayment', event_id: '7', user: { email: EMAIL, phone: PHONE } });
    expect(JSON.stringify(tiktok)).not.toMatch(/example|912/i);
  });

  it('is only the click without consent, and nothing without a click', () => {
    const click = { buyer: null, clickId: 'abc', clickIdType: 'fbclid' };
    expect(conversionEvent('meta', purchase(click))).toMatchObject({
      user_data: { fbc: 'fb.1.1798137005000.abc' },
    });
    expect(conversionEvent('tiktok', purchase(click))).toBeNull();
    expect(conversionEvent('meta', purchase({ buyer: null }))).toBeNull();
  });

  it('is for Google the click on its ad, in the time of Vietnam', () => {
    expect(conversionEvent('google', purchase())).toBeNull();
    expect(conversionEvent('google', purchase({ clickId: 'abc', clickIdType: 'gclid' }))).toEqual({
      ...{ gclid: 'abc', conversionDateTime: '2026-12-25 01:30:05+07:00', conversionValue: 1_230_000 },
      ...{ currencyCode: 'VND', orderId: '7' },
    });
  });
});
