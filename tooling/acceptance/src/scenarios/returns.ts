import { type ShopUnderTest } from '../recording/shop-under-test.ts';
import { buy, collect, deliver, photo, SKU, video } from './fixtures.ts';
import { type IScenario } from './scenario.interface.ts';

const buyDelivered = async (shop: ShopUnderTest, key: string): Promise<number> => {
  const orderId = await buy(shop, 'customer', { sku: SKU.returns, key, plan: 'deposit' });
  await deliver(shop, orderId);
  await collect(shop, orderId, `ACCEPTANCE-${key.toUpperCase()}`);
  return orderId;
};

/** Returns with an unboxing video: refused, partly refunded, exchanged, and taken back into stock. */
export const returns: IScenario = {
  name: '06-returns',
  visitors: ['admin', 'staff', 'customer', 'stranger'],
  run: async (shop) => {
    const orderId = await buyDelivered(shop, 'return-refund');
    for (const visitor of ['guest', 'stranger', 'customer'] as const)
      await shop.get(visitor, `/api/returns/orders/${orderId}`);
    const open = async (
      order: number,
      reason: string,
      evidenceIds: readonly number[],
      as: 'customer' | 'stranger' = 'customer',
    ) => {
      const detail = await shop.quietly('customer', 'GET', `/api/orders/${order}`);
      const items = [{ orderItemId: detail.number('items.0.id'), quantity: 1, reason }];
      return shop.post(as, '/api/returns', { orderId: order, items, evidenceIds });
    };
    const still = await shop.upload('customer', 'return', photo(31));
    const clip = await shop.upload('customer', 'return', video());
    await open(orderId, 'missing_accessories', [still]);
    await open(orderId, 'not a reason', [still, clip]);
    await open(orderId, 'missing_accessories', [still, clip], 'stranger');
    const refund = await open(orderId, 'missing_accessories', [still, clip]);
    await open(orderId, 'missing_accessories', [still, clip]);
    const mine = `/api/returns/${refund.number('data.id')}`;
    const admin = `/api/admin/returns/${refund.number('data.id')}`;
    for (const visitor of ['guest', 'stranger', 'customer'] as const) await shop.get(visitor, mine);

    const offer = { expectedVersion: 0, outcome: 'partial_refund', refundVnd: 40_000, details: 'Bù phụ kiện thiếu' };
    await shop.post('staff', `${admin}/resolution`, offer);
    await shop.post('admin', `${admin}/resolution`, { ...offer, refundVnd: 999_999_999 });
    await shop.post('admin', `${admin}/resolution`, offer);
    const paid = {
      expectedVersion: 1,
      externalReference: 'ACCEPTANCE-RETURN-PAYOUT',
      details: 'Đã chuyển khoản',
      moneyVerified: true,
    };
    await shop.post('admin', `${admin}/resolution/fulfill`, paid);
    await shop.post('stranger', `${mine}/decision`, { expectedVersion: 1, decision: 'accepted' });
    await shop.post('customer', `${mine}/decision`, { expectedVersion: 0, decision: 'accepted' });
    await shop.post('customer', `${mine}/decision`, { expectedVersion: 1, decision: 'accepted' });
    await shop.post('admin', `${admin}/resolution/fulfill`, { ...paid, moneyVerified: false });
    await shop.post('admin', `${admin}/resolution/fulfill`, paid);
    await shop.post('admin', `${admin}/resolution/fulfill`, paid);
    await shop.get('customer', mine);
    await shop.get('customer', '/api/loyalty');

    const exchanged = await buyDelivered(shop, 'return-exchange');
    const exchange = await open(exchanged, 'wrong_item', [await shop.upload('customer', 'return', video())]);
    const exchangePath = `returns/${exchange.number('data.id')}`;
    await shop.post('admin', `/api/admin/${exchangePath}/resolution`, {
      expectedVersion: 0,
      outcome: 'exchange',
      productId: await shop.productId(SKU.replacement),
      quantity: 1,
      details: 'Đổi mẫu cùng giá trị',
    });
    await shop.post('customer', `/api/${exchangePath}/decision`, { expectedVersion: 1, decision: 'accepted' });
    await shop.post('admin', `/api/admin/${exchangePath}/resolution/fulfill`, {
      expectedVersion: 1,
      externalReference: 'ACCEPTANCE-EXCHANGE',
      details: 'Đã gửi mẫu thay thế',
      handoverVerified: true,
    });

    const received = await buyDelivered(shop, 'return-received');
    const back = await open(received, 'defective', [await shop.upload('customer', 'return', video())]);
    const backPath = `/api/admin/returns/${back.number('data.id')}`;
    const item = (await shop.get('admin', backPath)).number('items.0.id');
    const intake = {
      decision: 'RECEIVED',
      items: [{ id: item, condition: 'new', refundAmount: 0 }],
      adminNote: 'Hàng còn nguyên',
    };
    await shop.put('staff', `${backPath}/intake`, intake);
    await shop.put('admin', `${backPath}/intake`, intake);
    await shop.put('admin', `${backPath}/items/${item}/restock`);
    await shop.put('admin', `${backPath}/items/${item}/restock`);
    await shop.get('staff', '/api/admin/returns?per_page=3');
    await shop.get('admin', `${backPath}/resolution`);
  },
};
