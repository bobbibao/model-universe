import { ACCOUNTS } from '../shop/environment.ts';
import { ADDRESS, checkoutBody, RECIPIENT, SKU } from './fixtures.ts';
import { type IScenario } from './scenario.interface.ts';

/** Points of the member programme: corrected by an admin, exchanged for a voucher and a gift, never below zero. */
export const points: IScenario = {
  name: '05-points',
  visitors: ['admin', 'staff', 'customer', 'stranger'],
  run: async (shop) => {
    const found = await shop.quietly('admin', 'GET', `/api/admin/users?q=${ACCOUNTS.stranger.email}&per_page=1`);
    const adjustment = {
      userId: found.number('items.0.id'),
      pointsDelta: 5000,
      reason: 'Cộng điểm để kiểm thử',
      requestKey: 'acceptance-points-1',
    };
    const adjust = '/api/admin/loyalty/adjustments';
    for (const visitor of ['guest', 'customer', 'staff'] as const) await shop.post(visitor, adjust, adjustment);
    await shop.post('admin', adjust, { ...adjustment, pointsDelta: 0 });
    await shop.post('admin', adjust, { ...adjustment, userId: 999_999 });
    await shop.post('admin', adjust, adjustment);
    await shop.post('admin', adjust, adjustment);
    await shop.post('admin', adjust, { ...adjustment, pointsDelta: 1 });
    const overview = await shop.get('stranger', '/api/loyalty');
    await shop.get('stranger', '/api/loyalty?locale=en');
    const reward = overview.list('rewards')[0]?.key;

    const redeem = (as: 'guest' | 'customer' | 'stranger', rewardKey: unknown, requestKey: string) =>
      shop.post(as, '/api/loyalty/redeem', { rewardKey, requestKey });
    await redeem('guest', reward, 'acceptance-redeem-1');
    await redeem('customer', reward, 'acceptance-redeem-1');
    await redeem('stranger', 'khong-co', 'acceptance-redeem-1');
    await redeem('stranger', reward, 'acceptance-redeem-1');
    await redeem('stranger', reward, 'acceptance-redeem-1');
    await shop.get('stranger', '/api/vouchers');

    const gift = await shop.post('admin', '/api/admin/loyalty/gifts', {
      productId: await shop.productId(SKU.points),
      pointsCost: 1000,
      titleEn: 'Acceptance gift',
      titleVi: 'Quà kiểm thử',
    });
    const redeemed = await redeem('stranger', `gift-${gift.number('id')}`, 'acceptance-redeem-gift');
    const delivery = `/api/loyalty/gifts/${redeemed.number('id')}/delivery`;
    const shipping = { shipping: RECIPIENT, deliveryAddress: ADDRESS };
    await shop.post('customer', delivery, shipping);
    await shop.post('stranger', delivery, shipping);
    await shop.get('admin', '/api/admin/loyalty');
    await shop.get('stranger', '/api/loyalty');

    const body = await checkoutBody(shop, {
      sku: SKU.points,
      key: 'acceptance-points-order',
      plan: 'full',
      as: 'stranger',
    });
    await shop.post('stranger', '/api/cart/quote', { items: body.items });
    await shop.post('stranger', '/api/promotions/checkin');
    await shop.post('stranger', '/api/promotions/checkin');
    for (const mission of ['khong-co', 'complete_profile', 'first_order', 'share', 'share'])
      await shop.post('stranger', `/api/promotions/missions/${mission}`);
  },
};
