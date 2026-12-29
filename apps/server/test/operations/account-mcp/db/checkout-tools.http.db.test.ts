import { CommandBus } from '@nestjs/cqrs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RecordProviderPaymentCommand } from '#modules/sales/payments/application/commands/record-provider-payment/record-provider-payment.command.js';
import { SCOPES_OF } from '#modules/operations/connections/index.js';
import { providerTransaction } from '#test/fakes/fake-payment-gateway.js';
import { addOrder } from '#test/fakes/order-rows.js';
import { type AccountTestbed, createAccountTestbed } from '../account-testbed.js';
import { OWN_ROWS } from '../own-rows.js';

const FEE = 30_000;
const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
const DELIVERY = JSON.stringify({
  ...{ provinceCode: '1', provinceName: 'Hà Nội', districtCode: '2', districtName: 'Ba Đình', communeCode: '3' },
  ...{ communeName: 'Kim Mã', street: '12 Kim Mã', latitude: null, longitude: null },
});

let bed: AccountTestbed;
let userId: number;
let token: string;
let addressId: number;
let productId: number;
beforeAll(async () => {
  bed = await createAccountTestbed();
});
afterAll(() => bed.app.close());
beforeEach(async () => {
  bed.gateway.isEnabled = true;
  userId = await bed.addUser('USER');
  token = await bed.connectCustomer(userId);
  addressId = await addAddress(userId);
  productId = await bed.addKit();
});

const addAddress = async (ownerId: number) => {
  const id = await OWN_ROWS.addressId!.add(bed.sequelize, ownerId, 0);
  await bed.sequelize.query('UPDATE identity.customer_address SET delivery = :delivery WHERE id = :id', {
    replacements: { id, delivery: DELIVERY },
  });
  return id;
};
const bag = (more: object = {}) => ({ items: [{ productId, quantity: 1 }], addressId, ...more });
const prepare = (more: object = {}, of = token) => bed.call(of, 'prepare_order', bag({ paymentPlan: 'full', ...more }));
interface ICheckout {
  readonly id: number;
  readonly orderId: number | null;
  readonly status: string;
  readonly upfrontDueVnd: number;
  readonly payment: { readonly checkoutUrl: string } | null;
}
const order = async (more: object = {}) => {
  const { body } = await prepare(more);
  const done = await bed.call(token, 'confirm_change', { changeId: body.changeId });
  return { ...done, checkout: done.body.answer as ICheckout };
};
/** payOS reports money for the last QR. */
const pay = (amountVnd: number) => {
  const { providerOrderCode } = bed.gateway.created.at(-1)!;
  return bed.app.get(CommandBus).execute(
    new RecordProviderPaymentCommand({
      ...{ providerOrderCode, amountVnd, verifiedBy: 'payos_webhook' },
      transactions: [providerTransaction(`FT-${providerOrderCode}`, amountVnd)],
    }),
  );
};
const ordersOf = (ownerId = userId) =>
  bed.readRows<{ id: number; totalVnd: number }>(
    'SELECT id, total_vnd AS "totalVnd" FROM orders."order" WHERE user_id = :ownerId',
    { ownerId },
  );

describe('a cart', () => {
  it('has the prices of the shop, the fee of the delivery and the addresses to choose from', async () => {
    const { body } = await bed.call(token, 'price_cart', bag({ addressId: undefined }));
    const cart = body.answer as { totalVnd: number; products: unknown[] };
    expect(cart).toMatchObject({ shippingFeeVnd: null, canBeOrdered: true, addresses: [{ addressId, label: 'Nhà' }] });
    expect(cart.products).toMatchObject([{ productId, quantity: 1, status: 'OK' }]);
    expect((await bed.call(token, 'price_cart', bag())).body).toMatchObject({
      answer: { shippingFeeVnd: FEE, totalVnd: cart.totalVnd + FEE, carrier: { carrierName: 'Fake Express' } },
    });
  });

  it('says what is not there, and orders none of it', async () => {
    const items = [{ productId, quantity: 100 }];
    const { body } = await prepare({ items });
    expect(body).toMatchObject({ answer: { canBeOrdered: false, products: [{ status: 'INSUFFICIENT_STOCK' }] } });
    expect(body.changeId).toBeUndefined();
  });

  it('goes to nobody else', async () => {
    const foreign = await addAddress(await bed.addUser('USER'));
    expect((await bed.call(token, 'price_cart', bag({ addressId: foreign }))).text).toContain('no such address');
    expect((await prepare({ addressId: foreign })).text).toContain('no such address');
  });
});

describe('an order', () => {
  it('is shown first, then keeps the goods and answers the link and the QR code, and is there once the money is', async () => {
    const prepared = await prepare();
    const { totalVnd } = (prepared.body as unknown as { order: { totalVnd: number } }).order;
    expect(prepared.body).toMatchObject({
      sentence: 'Đặt hàng: shop giữ hàng và mở mã QR, đơn có sau khi bạn trả tiền',
      order: { payNowVnd: totalVnd, address: { recipientName: 'Nguyễn An' }, products: [{ productId }] },
    });
    expect(await bed.call(token, 'pay_order')).toMatchObject({ isError: true });

    const { changeId } = prepared.body;
    const { body, picture } = await bed.call(token, 'confirm_change', { changeId });
    const checkout = body.answer as ICheckout;
    expect(checkout).toMatchObject({ status: 'OPEN', orderId: null, upfrontDueVnd: totalVnd });
    expect(checkout.payment?.checkoutUrl).toMatch(/^https:\/\/pay\.payos\.vn\//);
    expect(picture?.subarray(0, 8)).toEqual(PNG);
    expect(await ordersOf()).toEqual([]);

    // The same picture again, and nothing twice.
    const waiting = await bed.call(token, 'pay_order');
    expect(waiting).toMatchObject({ body: { answer: { id: checkout.id, status: 'OPEN' } }, picture });
    await bed.call(token, 'confirm_change', { changeId });
    expect((await prepare({ paymentPlan: 'deposit' })).isError).toBe(false);

    await pay(totalVnd);
    const [placed] = await ordersOf();
    expect(placed).toMatchObject({ totalVnd });
    const paid = await bed.call(token, 'pay_order', { checkoutId: checkout.id });
    expect(paid).toMatchObject({ body: { answer: { status: 'COMPLETED', orderId: placed!.id } }, picture: null });
  });

  it('asks only for the deposit when the person chose that', async () => {
    const prepared = await prepare({ paymentPlan: 'deposit' });
    const { payNowVnd, totalVnd } = (prepared.body as unknown as { order: Record<string, number> }).order;
    expect(payNowVnd).toBeLessThan(totalVnd!);
    expect((await order({ paymentPlan: 'deposit' })).checkout.upfrontDueVnd).toBe(payNowVnd);
  });

  it('is not made at another price than the one the person said yes to', async () => {
    const { body } = await prepare();
    await bed.sequelize.query('UPDATE products.product SET price_vnd = price_vnd + 50000 WHERE id = :productId', {
      replacements: { productId },
    });
    const { isError, text } = await bed.call(token, 'confirm_change', { changeId: body.changeId });
    expect({ isError, text }).toMatchObject({
      isError: true,
      text: expect.stringContaining('PRICE_CHANGED') as string,
    });
  });

  it('says what to do when the goods are gone, or the time to pay is over', async () => {
    const { body } = await prepare();
    const setStock = (stock: number) =>
      bed.sequelize.query('UPDATE products.product SET stock = :stock WHERE id = :productId', {
        replacements: { stock, productId },
      });
    await setStock(0);
    const gone = await bed.call(token, 'confirm_change', { changeId: body.changeId });
    expect(gone).toMatchObject({ isError: true, body: { reason: 'CART_INVALID' } });
    expect(gone.text).toContain('price_cart says how many there are now');

    await setStock(1);
    const { checkout } = await order();
    await setStock(1);
    const second = await prepare();
    const pending = await bed.call(token, 'confirm_change', { changeId: second.body.changeId });
    expect(pending).toMatchObject({ isError: true, body: { reason: 'CHECKOUT_PENDING' } });
    expect(pending.text).toContain('pay_order shows it');

    await bed.sequelize.query(
      `UPDATE checkout.checkout_session SET expires_at = now() - interval '1 second' WHERE id = :id`,
      { replacements: { id: checkout.id } },
    );
    const over = await bed.call(token, 'pay_order', { checkoutId: checkout.id });
    expect(over).toMatchObject({ body: { answer: { status: 'EXPIRED', payment: null } }, picture: null });
    expect(over.text).toContain('prepare a new order');
    expect((await bed.call(token, 'pay_order')).text).toContain('its time ran out');
  });

  it('can be fetched at the shop, by somebody with a name and a phone', async () => {
    const date = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    const visit = { addressId: undefined, visit: { date, slot: '12-15' } };
    expect((await prepare(visit)).text).toContain('name and phone');
    const { body } = await prepare({ ...visit, contact: { recipientName: 'Lê Bình', phone: '0901234567' } });
    expect(await bed.call(token, 'confirm_change', { changeId: body.changeId })).toMatchObject({ isError: false });
    expect((await prepare({ addressId: undefined })).text).toContain('Ask the person where');
  });

  it('is paid by hand while payOS is closed', async () => {
    bed.gateway.isEnabled = false;
    const { body } = await prepare();
    expect(body).toMatchObject({ sentence: 'Đặt hàng và chuyển khoản bằng tay' });
    const placed = await bed.call(token, 'confirm_change', { changeId: body.changeId });
    const { orderId } = placed.body.answer as { orderId: number };
    expect(await bed.call(token, 'pay_order', { orderId })).toMatchObject({
      body: { answer: { orderId, paid: false, link: null } },
      picture: null,
    });
    // The shop opens payOS again: the order can be paid with a QR code.
    bed.gateway.isEnabled = true;
    const { body: paying, picture } = await bed.call(token, 'pay_order', { orderId });
    expect(paying).toMatchObject({ answer: { link: { checkoutUrl: expect.stringContaining('https://') as string } } });
    expect(picture?.subarray(0, 8)).toEqual(PNG);
    // Once open, it is the same link.
    const links = bed.gateway.created.length;
    await bed.call(token, 'pay_order', { orderId });
    expect(bed.gateway.created).toHaveLength(links);
  });

  it('is seen and paid by nobody else', async () => {
    const { checkout } = await order();
    const { id: orderId } = await addOrder(bed.sequelize, [await bed.addKit()], { user_id: userId });
    const stranger = await bed.connectCustomer(await bed.addUser('USER'));
    for (const input of [{ checkoutId: checkout.id }, { orderId }, {}])
      expect(await bed.call(stranger, 'pay_order', input)).toMatchObject({ isError: true, picture: null });
  });

  it('needs the right to order', async () => {
    const reader = await bed.connectCustomer(
      userId,
      SCOPES_OF.shop.filter((scope) => scope !== 'my-orders:write'),
    );
    for (const [tool, input] of [
      ['prepare_order', bag({ paymentPlan: 'full' })],
      ['pay_order', {}],
    ] as const) {
      const refused = await bed.callTool(reader, tool, { input, audience: 'shop' }).expect(403);
      expect(refused.get('WWW-Authenticate')).toContain('my-orders:write');
    }
  });
});
