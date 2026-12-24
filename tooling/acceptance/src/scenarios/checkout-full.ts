import { buy, checkoutBody, deliver, REFUND_ACCOUNT, SKU } from './fixtures.ts';
import { confirmByBank } from './money.ts';
import { type IScenario } from './scenario.interface.ts';

/** The whole price by QR: abandoned, underpaid, cancelled with a refund by a second person, and delivered. */
export const checkoutFull: IScenario = {
  name: '03-checkout-full',
  visitors: ['admin', 'staff', 'finance', 'customer', 'stranger'],
  run: async (shop) => {
    const purchase = { sku: SKU.full, plan: 'full' } as const;
    const abandoned = await shop.post(
      'customer',
      '/api/checkout/sessions',
      await checkoutBody(shop, { ...purchase, key: 'acceptance-full-abandoned' }),
    );
    await shop.post('customer', `/api/checkout/sessions/${abandoned.number('id')}/cancel`);
    await shop.get('customer', `/api/checkout/sessions/${abandoned.number('id')}`);

    const underpaid = await shop.post(
      'customer',
      '/api/checkout/sessions',
      await checkoutBody(shop, { ...purchase, key: 'acceptance-full-underpaid' }),
    );
    await shop.payQr(underpaid.text('payment.description'), 1000);
    await shop.get('customer', `/api/checkout/sessions/${underpaid.number('id')}`);
    await shop.post('customer', `/api/checkout/sessions/${underpaid.number('id')}/cancel`);

    const cancelled = await buy(shop, 'stranger', { ...purchase, key: 'acceptance-full-cancelled' });
    await shop.get('stranger', `/api/orders/${cancelled}`);
    await shop.put('customer', `/api/orders/${cancelled}/cancel`, { reason: 'changed_mind' });
    await shop.put('stranger', `/api/orders/${cancelled}/cancel`, { reason: 'not a reason' });
    await shop.put('stranger', `/api/orders/${cancelled}/cancel`, { reason: 'changed_mind' });
    await shop.put('stranger', `/api/orders/${cancelled}/cancel`, { reason: 'changed_mind' });
    const cancellation = { status: 'CANCELLED', reason: 'customer_request' };
    await shop.put('staff', `/api/admin/orders/${cancelled}/status`, cancellation);
    await shop.put('admin', `/api/admin/orders/${cancelled}/status`, cancellation);
    const order = await shop.get('stranger', `/api/orders/${cancelled}`);

    const refund = {
      ...REFUND_ACCOUNT,
      amountVnd: order.number('prepaidVnd'),
      requestKey: 'acceptance-full-refund',
      reason: 'Hoàn tiền đơn đã hủy',
    };
    const request = `/api/orders/${cancelled}/refund-request`;
    await shop.post('guest', request, refund);
    await shop.post('customer', request, refund);
    await shop.post('stranger', request, { ...refund, amountVnd: refund.amountVnd + 1 });
    await shop.post('stranger', request, { ...refund, bankName: 'VCB' });
    const operation = await shop.post('stranger', request, refund);
    await shop.post('stranger', request, refund);
    const decision = `/api/admin/commerce/money-operations/${operation.number('id')}/decision`;
    const payout = { refund: operation, key: refund.requestKey };
    const approval = { expectedVersion: 0, approved: true, reason: 'Đã đối chiếu sổ quỹ' };
    for (const visitor of ['guest', 'stranger', 'staff'] as const) await shop.post(visitor, decision, approval);
    await confirmByBank(shop, payout);
    await shop.post('finance', decision, { ...approval, expectedVersion: 9 });
    await shop.post('finance', decision, approval);
    await shop.post('finance', decision, approval);
    await confirmByBank(shop, payout, { amountVnd: 1 });
    await confirmByBank(shop, payout);
    await confirmByBank(shop, payout);
    await shop.get('stranger', `/api/orders/${cancelled}`);
    await shop.get('stranger', '/api/notifications');

    const delivered = await buy(shop, 'customer', { ...purchase, key: 'acceptance-full-delivered' });
    await deliver(shop, delivered);
    await shop.get('customer', `/api/orders/${delivered}`);
    await shop.get('customer', '/api/loyalty');
  },
};
