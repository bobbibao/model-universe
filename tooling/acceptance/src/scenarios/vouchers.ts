import { checkoutBody, SKU } from './fixtures.ts';
import { type IScenario } from './scenario.interface.ts';

/** Codes an owner creates, why each does or does not apply to a cart, and what one takes off an order. */
export const vouchers: IScenario = {
  name: '04-vouchers',
  visitors: ['admin', 'staff', 'customer', 'stranger'],
  run: async (shop) => {
    const productId = await shop.productId(SKU.vouchers);
    const items = [{ productId, quantity: 1 }];
    const base = {
      title: 'Mã kiểm thử',
      usageLimit: 40,
      startDate: '2026-12-01T00:00:00.000Z',
      expirationDate: '2027-12-01T00:00:00.000Z',
      isPublic: true,
    };
    const create = (coupon: object) => shop.post('admin', '/api/admin/coupons', { ...base, ...coupon });
    await shop.post('staff', '/api/admin/coupons', { ...base, code: 'NHANVIEN', discountPercent: 5 });
    const percent = await create({ code: 'GIAM5', discountPercent: 5, maxDiscountVnd: 100_000 });
    await create({ code: 'GIAM5', discountPercent: 5 });
    await create({ code: 'QUATAY', discountPercent: 101 });
    await create({ code: 'FREESHIP', benefitType: 'freeship', maxShippingVnd: 30_000 });
    await create({ code: 'DONLON', discountPercent: 5, minOrderVnd: 900_000_000 });
    await create({ code: 'KIMCUONG', discountPercent: 5, minTier: 'DIAMOND' });
    await create({ code: 'MAUKHAC', discountPercent: 5, eligibleSkus: [SKU.points] });
    await create({ code: 'NHIEUMON', discountPercent: 5, cartType: 'basket' });
    await create({ code: 'HETHAN', discountPercent: 5, startDate: '2026-01-01', expirationDate: '2026-02-01' });
    const claimed = await create({ code: 'PHAINHAN', discountPercent: 5, requiresClaim: true, claimLimit: 1 });

    await shop.get('guest', '/api/promotions/hub');
    await shop.get('customer', '/api/promotions/hub');
    await shop.get('customer', '/api/vouchers');
    await shop.post('customer', '/api/vouchers/evaluate', { items, shippingFeeVnd: 30_000 });
    await shop.post('customer', '/api/vouchers/evaluate', { items, codes: ['GIAM5', 'FREESHIP', 'KHONGCO'] });
    await shop.post('customer', '/api/vouchers/add-ons', { items });
    for (const code of ['GIAM5', 'DONLON', 'KIMCUONG', 'HETHAN', 'KHONGCO'])
      await shop.get('customer', `/api/coupons/${code}/validate?subtotal=3000000`);
    await shop.get('guest', '/api/coupons/GIAM5/validate?subtotal=3000000');
    for (const visitor of ['guest', 'customer', 'customer', 'stranger'] as const)
      await shop.post(visitor, `/api/promotions/vouchers/${claimed.number('id')}/claim`);

    const attempt = async (key: string, couponCode: string) =>
      shop.post(
        'customer',
        '/api/checkout/sessions',
        await checkoutBody(shop, { sku: SKU.vouchers, key, plan: 'full', extra: { couponCode } }),
      );
    for (const code of ['KHONGCO', 'HETHAN', 'DONLON', 'KIMCUONG', 'MAUKHAC', 'NHIEUMON'])
      await attempt(`acceptance-voucher-${code}`, code);
    const session = await attempt('acceptance-voucher', 'GIAM5');
    await shop.payQr(session.text('payment.description'));
    const paid = await shop.get('customer', `/api/checkout/sessions/${session.number('id')}`);
    await shop.get('customer', `/api/orders/${paid.number('orderId')}`);

    const coupon = `/api/admin/coupons/${percent.number('id')}`;
    await shop.get('admin', '/api/admin/coupons?q=GIAM');
    await shop.get('admin', `/api/admin/pricing/coupons/${percent.number('id')}/simulate`, { couponCode: 'GIAM5' });
    await shop.put('admin', coupon, { ...base, code: 'GIAM5', discountPercent: 4 });
    await shop.put('customer', `/api/orders/${paid.number('orderId')}/cancel`, { reason: 'changed_mind' });
    await shop.get('admin', '/api/admin/coupons?q=GIAM');
    await shop.send('admin', 'DELETE', coupon);
  },
};
