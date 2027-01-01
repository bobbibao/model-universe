import { ADDRESS, RECIPIENT, REFUND_ACCOUNT, SKU } from './fixtures.ts';
import { confirmByBank } from './money.ts';
import { type IScenario } from './scenario.interface.ts';

const TERMS_VERSION = 'hold-deposit-2026-10-28';

/** A model kept for a customer against a deposit: paid, topped up, delivered, cancelled, refunded. */
export const holds: IScenario = {
  name: '07-holds',
  visitors: ['admin', 'staff', 'finance', 'customer', 'stranger'],
  run: async (shop) => {
    const productId = await shop.productId(SKU.hold);
    const quote = await shop.post('customer', '/api/reservations/quote', { productId, quantity: 1 });
    await shop.post('customer', '/api/reservations/quote', { productId, quantity: 999 });
    const request = {
      productId,
      quantity: 1,
      expectedTotal: quote.number('totalVnd'),
      termsAccepted: true,
      termsVersion: TERMS_VERSION,
    };
    const create = (requestKey: string, extra: object = {}) =>
      shop.post('customer', '/api/reservations', { ...request, requestKey, ...extra });
    await shop.post('guest', '/api/reservations', { ...request, requestKey: 'acceptance-hold' });
    await create('acceptance-hold', { termsAccepted: false });
    await create('acceptance-hold', { expectedTotal: 1 });
    await create('acceptance-hold', { productId: await shop.productId(SKU.full) });
    const hold = await create('acceptance-hold');
    await create('acceptance-hold');
    const mine = `/api/reservations/${hold.number('id')}`;
    const admin = `/api/admin/reservations/${hold.number('id')}`;
    for (const visitor of ['guest', 'stranger', 'customer'] as const) await shop.get(visitor, mine);

    const minimum = Math.ceil(request.expectedTotal / 5);
    await shop.post('stranger', `${mine}/payment-link`, { amountVnd: minimum });
    const link = await shop.post('customer', `${mine}/payment-link`, { amountVnd: minimum });
    await shop.post('customer', `${mine}/payment-link`, { amountVnd: minimum + 1 });
    await shop.payQr(link.text('description'));
    await shop.post('customer', `${mine}/sync-payment`);
    await shop.get('customer', mine);
    await shop.get('customer', '/api/reservations/notifications');

    const payment = {
      amountVnd: 100_000,
      externalReference: 'ACCEPTANCE-HOLD-TOPUP',
      reason: 'Đã đối chiếu sao kê',
      moneyVerified: true,
      bankEvidenceReference: 'ACCEPTANCE-STATEMENT',
    };
    await shop.post('staff', `${admin}/payment`, payment);
    await shop.post('admin', `${admin}/payment`, { ...payment, moneyVerified: false });
    await shop.post('admin', `${admin}/payment`, payment);
    await shop.post('admin', `${admin}/payment`, payment);
    await shop.post('admin', `${admin}/extend`, { days: 2, reason: 'Khách xin thêm ngày' });
    await shop.post('admin', `${admin}/unknown`, {});
    const delivery = { deliveryMethod: 'delivery', shipping: RECIPIENT, deliveryAddress: ADDRESS };
    await shop.post('stranger', `${mine}/delivery`, delivery);
    await shop.post('customer', `${mine}/delivery`, delivery);
    await shop.post('customer', `${mine}/cancel-delivery`);
    await shop.post('customer', `${mine}/delivery`, delivery);
    const confirmed = await shop.post('admin', `${admin}/confirm-delivery`);
    await shop.post('admin', `${admin}/confirm-delivery`);
    await shop.get('customer', `/api/orders/${confirmed.number('orderId')}`);

    const second = await create('acceptance-hold-refunded');
    const [customerView, adminView] = ['', '/admin'].map((part) => `/api${part}/reservations/${second.number('id')}`);
    await shop.post('admin', `${adminView}/payment`, {
      ...payment,
      amountVnd: minimum,
      externalReference: 'ACCEPTANCE-HOLD-SECOND',
    });
    await shop.post('stranger', `${customerView}/cancel`, { reason: 'Không phải của tôi' });
    await shop.post('customer', `${customerView}/cancel`, { reason: 'Đổi ý' });
    await shop.post('admin', `${adminView}/cancel`, { reason: 'Đồng ý hủy, không giữ cọc' });
    const refund = {
      ...REFUND_ACCOUNT,
      amountVnd: minimum,
      requestKey: 'acceptance-hold-refund',
      reason: 'Hoàn cọc đã hủy',
    };
    await shop.post('stranger', `${customerView}/refund-request`, refund);
    await shop.post('customer', `${customerView}/refund-request`, { ...refund, amountVnd: minimum + 1 });
    const operation = await shop.post('customer', `${customerView}/refund-request`, refund);
    await shop.post('finance', `/api/admin/commerce/money-operations/${operation.number('id')}/decision`, {
      expectedVersion: 0,
      approved: true,
      reason: 'Đã đối chiếu',
    });
    await confirmByBank(shop, { refund: operation, key: refund.requestKey });
    await shop.get('customer', customerView ?? '');
    await shop.get('customer', '/api/reservations');
    for (const visitor of ['staff', 'admin'] as const)
      for (const view of ['', '/expired']) await shop.get(visitor, `/api/admin/reservations${view}`);
  },
};
