import { z } from 'zod';
import { ADDRESS, RECIPIENT } from '../../src/scenarios/fixtures.ts';
import { startApplication } from '../new/connected-application.ts';
import { letCustomersIn, signInAtConsent } from '../new/customer-connection.ts';
import { madeUpShop, MODELS } from '../new/made-up-shop.ts';
import { orderCard } from '../new/shopping.ts';
import { expect, open, test } from '../test.ts';

const RIGHTS = 'my-orders:read my-orders:write my-points:read my-account:read my-account:write';
const found = z.object({ products: z.array(z.object({ id: z.int(), name: z.string() })) });
const priced = z.object({ answer: z.object({ addresses: z.array(z.object({ addressId: z.int() })) }) });
const kept = z.object({ answer: z.object({ id: z.int() }) });
const prepared = z.object({
  changeId: z.uuid(),
  order: z.object({ payNowVnd: z.int(), products: z.array(z.object({ name: z.string() })) }),
});
const checkoutSchema = z.object({
  answer: z.object({
    id: z.int(),
    status: z.string(),
    orderId: z.int().nullable(),
    payment: z.object({ description: z.string(), checkoutUrl: z.url(), amountVnd: z.int() }).nullable(),
  }),
});

test('a customer orders from Claude Code and pays the QR code', async ({ browser, page, request }, { project }) => {
  await letCustomersIn(browser, project);
  const claude = await startApplication('/api/mcp/account', RIGHTS);
  await signInAtConsent(page, claude, project.name);
  await page.getByRole('button', { name: 'Cho phép', exact: true }).click();
  await expect(page.getByText('Back in Claude Code')).toBeVisible();
  await claude.finish(request);

  const { products } = found.parse(await claude.answerOf(request, 'search_products', { text: MODELS.bought.name }));
  const productId = products.find(({ name }) => name === MODELS.bought.name)?.id;
  const items = [{ productId, quantity: 1 }];
  // The first order asks for an address, which the account keeps.
  const cart = priced.parse(await claude.answerOf(request, 'price_cart', { items })).answer;
  expect(cart.addresses).toEqual([]);
  const address = {
    ...{ operation: 'Addresses.add', idempotencyKey: crypto.randomUUID() },
    input: { label: 'Nhà', shipping: RECIPIENT, delivery: ADDRESS },
  };
  const { id: addressId } = kept.parse(await claude.answerOf(request, 'change_shop', address)).answer;
  const choice = { items, addressId, paymentPlan: 'full' };
  const { changeId, order } = prepared.parse(await claude.answerOf(request, 'prepare_order', choice));
  expect(order.products).toEqual([{ name: MODELS.bought.name }]);

  // The customer says yes, and sees the QR code in the conversation.
  const { answer, picture = '' } = await claude.answerWithPicture(request, 'confirm_change', { changeId });
  const { id: checkoutId, payment } = checkoutSchema.parse(answer).answer;
  expect(payment?.amountVnd).toBe(order.payNowVnd);
  await page.setContent(`<img alt="QR" src="data:image/png;base64,${picture}">`);
  const drawn = await page.getByRole('img', { name: 'QR' }).boundingBox();
  expect(drawn?.width).toBeGreaterThan(200);

  const state = async () => checkoutSchema.parse(await claude.answerOf(request, 'pay_order', { checkoutId })).answer;
  expect(await state()).toMatchObject({ status: 'OPEN', orderId: null });
  await madeUpShop().payQr(payment?.description ?? '');
  await expect.poll(async () => (await state()).status).toBe('COMPLETED');

  const { orderId } = await state();
  await open(page, '/vi/order-history');
  await expect(orderCard(page, orderId ?? 0)).toContainText(MODELS.bought.name);
});
