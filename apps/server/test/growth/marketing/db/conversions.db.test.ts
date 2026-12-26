import type { INestApplication } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { NotePurchaseOnOrderPlacedHandler } from '#modules/growth/marketing/application/conversions/event-handlers/note-purchase-on-order-placed.handler.js';
import {
  CONVERSION_ACCOUNTS,
  type IConversionAccount,
} from '#modules/growth/marketing/application/conversions/ports/conversion-account.interface.js';
import type { AdPlatformName } from '#modules/growth/marketing/domain/shared/capability.js';
import { PlatformError } from '#modules/growth/marketing/domain/shared/platform.error.js';
import { MarketingFacade } from '#modules/growth/marketing/index.js';
import { addOrder } from '#test/fakes/order-rows.js';
import { addProduct } from '#test/fakes/product-rows.js';
import { insertRow } from '#test/support/insert-row.js';
import { startApi } from '#test/support/test-apps.js';

const sendToMeta = vi.fn<IConversionAccount['send']>();
const sendToGoogle = vi.fn<IConversionAccount['send']>();
const accounts = new Map<AdPlatformName, IConversionAccount>([
  ['meta', { mode: 'live', send: sendToMeta }],
  ['google', { mode: 'live', send: sendToGoogle }],
  ['tiktok', { mode: 'fake', send: () => Promise.reject(new Error('A simulated account sends nothing.')) }],
]);

let app: INestApplication;
let sequelize: Sequelize;
let productId: number;
beforeAll(async () => {
  app = await startApi({ override: (builder) => builder.overrideProvider(CONVERSION_ACCOUNTS).useValue(accounts) });
  sequelize = app.get(Sequelize);
  const at = { created_at: new Date(), updated_at: new Date() };
  await insertRow(sequelize, 'identity."user"', {
    ...{ email: 'buyer@test.example', password_hash: '-', first_name: 'An', last_name: 'Lê', role: 'USER', ...at },
  });
  productId = await addProduct(sequelize, { sku: 'KIT-1' });
});
afterAll(() => app.close());
beforeEach(async () => {
  sendToMeta.mockReset().mockResolvedValue();
  sendToGoogle.mockReset().mockResolvedValue();
  await sequelize.query('TRUNCATE marketing.conversion_event');
});

const order = async (columns: object = {}): Promise<number> =>
  (await addOrder(sequelize, [productId], { ...columns })).id;
const placed = (orderId: number) =>
  app
    .get(NotePurchaseOnOrderPlacedHandler)
    .handle({ id: `placed-${orderId}`, payload: { orderId, customerUserId: 1 } } as never);
const noted = () =>
  sequelize.query<{ platform: string; status: string; error: string | null }>(
    'SELECT platform, status, error FROM marketing.conversion_event ORDER BY id',
    { type: QueryTypes.SELECT },
  );
const followUp = () => app.get(MarketingFacade).followUp();

it('tells each platform once, and those that are simulated nothing', async () => {
  const orderId = await order({ has_marketing_consent: true });
  await placed(orderId);
  // The event can come twice.
  await placed(orderId);
  expect(await noted()).toEqual([
    { platform: 'meta', status: 'waiting', error: null },
    { platform: 'google', status: 'skipped', error: null },
    { platform: 'tiktok', status: 'fake', error: null },
  ]);
  await followUp();
  await followUp();
  expect(sendToMeta).toHaveBeenCalledTimes(1);
  expect(sendToMeta.mock.calls[0]?.[0]).toMatchObject({
    ...{ event_id: String(orderId), custom_data: { value: 1_000_000, content_ids: [String(productId)] } },
    user_data: { em: [expect.stringMatching(/^[0-9a-f]{64}$/)], ph: [expect.stringMatching(/^[0-9a-f]{64}$/)] },
  });
  expect((await noted())[0]).toMatchObject({ platform: 'meta', status: 'sent' });
});

it('says nothing about a customer who did not agree and came by themselves', async () => {
  await placed(await order());
  expect((await noted()).map(({ status }) => status)).toEqual(['skipped', 'skipped', 'skipped']);
});

it('asks a silent platform again, but not for ever, and the others meanwhile', async () => {
  const consent = { has_marketing_consent: true };
  await placed(await order(consent));
  await placed(await order({ ...consent, click_id: 'abc', click_id_type: 'gclid' }));
  sendToMeta.mockRejectedValue(new PlatformError('Meta', 'no answer.', { isRefused: false, isRetryable: true }));
  await followUp();
  expect(sendToMeta).toHaveBeenCalledTimes(1);
  expect(sendToGoogle).toHaveBeenCalledTimes(1);
  expect((await noted()).filter(({ platform }) => platform === 'meta')).toEqual([
    { platform: 'meta', status: 'waiting', error: 'Meta: no answer.' },
    { platform: 'meta', status: 'waiting', error: null },
  ]);
  await sequelize.query(`UPDATE marketing.conversion_event SET created_at = now() - interval '25 hours'`);
  await followUp();
  expect((await noted()).filter(({ platform }) => platform === 'meta').map(({ status }) => status)).toEqual([
    'failed',
    'failed',
  ]);
});

it('keeps why a platform refused', async () => {
  await placed(await order({ has_marketing_consent: true }));
  sendToMeta.mockRejectedValue(new PlatformError('Meta', 'Invalid pixel', { isRefused: true }));
  await followUp();
  await followUp();
  expect(sendToMeta).toHaveBeenCalledTimes(1);
  expect((await noted())[0]).toEqual({ platform: 'meta', status: 'failed', error: 'Meta: Invalid pixel' });
});
