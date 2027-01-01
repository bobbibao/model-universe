import { ADDRESS, checkoutBody, collect, deliver, SKU } from './fixtures.ts';
import { type IScenario } from './scenario.interface.ts';

/** A 10% deposit by QR, the rest in cash to the carrier, from the cart to the points. */
export const checkoutDeposit: IScenario = {
  name: '02-checkout-deposit',
  visitors: ['admin', 'staff', 'customer', 'stranger'],
  run: async (shop) => {
    const purchase = { sku: SKU.deposit, key: 'acceptance-deposit', plan: 'deposit', quantity: 2 } as const;
    const body = await checkoutBody(shop, purchase);
    const stock = `/api/products/${await shop.productId(SKU.deposit)}`;
    await shop.post('guest', '/api/cart/quote', { items: body.items });
    await shop.post('guest', '/api/shipping/quote', { items: body.items, address: ADDRESS });

    // Refused before any money is asked for.
    await shop.post('guest', '/api/checkout/sessions', body);
    await shop.post('customer', '/api/checkout/sessions', { ...body, requestKey: 'short' });
    await shop.post('customer', '/api/checkout/sessions', { ...body, paymentPlan: undefined });
    await shop.post('customer', '/api/checkout/sessions', { ...body, depositVnd: 1000 });
    await shop.post('customer', '/api/checkout/sessions', { ...body, expectedTotal: 1 });
    await shop.post('customer', '/api/checkout/sessions', { ...body, items: [{ ...body.items[0], quantity: 999 }] });
    await shop.post('customer', '/api/checkout/sessions', { ...body, items: [] });
    await shop.post('customer', '/api/checkout/sessions', { ...body, deliveryAddress: { street: '12 Lê Lợi' } });

    const session = await shop.post('customer', '/api/checkout/sessions', body);
    const sessionPath = `/api/checkout/sessions/${session.number('id')}`;
    const memo = session.text('payment.description');
    await shop.get('guest', stock);
    await shop.post('customer', '/api/checkout/sessions', body);
    await shop.post('customer', '/api/checkout/sessions', { ...body, items: [{ ...body.items[0], quantity: 1 }] });
    await shop.post('customer', '/api/checkout/sessions', { ...body, requestKey: 'acceptance-deposit-2' });
    await shop.post('customer', `${sessionPath}/plan`, { paymentPlan: 'full' });
    for (const visitor of ['guest', 'stranger', 'admin'] as const) {
      await shop.get(visitor, sessionPath);
      await shop.post(visitor, `${sessionPath}/cancel`);
    }

    await shop.post('guest', '/api/payments/payos/webhook', { code: '00', data: {}, signature: 'forged' });
    await shop.payQr(memo);
    await shop.payQr(memo);
    const orderId = (await shop.get('customer', sessionPath)).number('orderId');
    const orderPath = `/api/orders/${orderId}`;
    await shop.get('guest', stock);
    await shop.get('customer', '/api/orders?per_page=1');
    await shop.get('customer', '/api/orders/summary');
    for (const visitor of ['customer', 'guest', 'stranger'] as const)
      for (const view of ['', '/payment', '/payment-status', '/tracking']) await shop.get(visitor, orderPath + view);

    await deliver(shop, orderId);
    await shop.get('customer', orderPath);
    await shop.get('customer', '/api/notifications');
    await shop.get('customer', '/api/loyalty');
    await shop.put('customer', `${orderPath}/cancel`, { reason: 'changed_mind' });
    const wrongAmount = {
      amountVnd: 1,
      externalReference: 'ACCEPTANCE-COD-1',
      moneyVerified: true,
      reason: 'Sai số tiền',
    };
    await shop.post('staff', `/api/admin/orders/${orderId}/collection`, wrongAmount);
    await shop.post('admin', `/api/admin/orders/${orderId}/collection`, wrongAmount);
    await collect(shop, orderId, 'ACCEPTANCE-COD-1');
    await collect(shop, orderId, 'ACCEPTANCE-COD-2');
    await shop.get('customer', orderPath);
    await shop.get('customer', '/api/loyalty');
  },
};
