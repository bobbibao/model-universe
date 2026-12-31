import { randomUUID } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import { type Method } from '../../src/recording/api-client.ts';
import { type ApiResponse } from '../../src/recording/api-response.ts';
import { type Account, ShopUnderTest, type Visitor } from '../../src/recording/shop-under-test.ts';
import { checkoutBody, deliver } from '../../src/scenarios/fixtures.ts';
import { ACCOUNTS } from '../../src/shop/environment.ts';
import { saveAdminSessions } from './admin-session.ts';
import { OUTSIDE_URL, STORE_URL } from './targets.ts';

/** Who shops on each width. */
const CUSTOMERS = { phone: 'customer', desktop: 'stranger' } as const satisfies Record<string, Account>;
export const customerOf = (width: string): Account => (width === 'phone' ? CUSTOMERS.phone : CUSTOMERS.desktop);

/** Made-up models with the price the pages show. */
export const MODELS = {
  bought: { name: 'Mẫu thử Sao Băng', sku: 'THU-SAO-BANG', slug: 'mau-thu-sao-bang', priceVnd: 600_000 },
  returned: { name: 'Mẫu thử Hải Đăng', sku: 'THU-HAI-DANG', slug: 'mau-thu-hai-dang', priceVnd: 500_000 },
  held: { name: 'Mẫu thử Núi Lửa', sku: 'THU-NUI-LUA', slug: 'mau-thu-nui-lua', priceVnd: 1_500_000 },
} as const;
export const HOLD_RULE_VERSION = 'hold-deposit-2026-10-28';
const STOCK = 20;
/** What the owner enters is what remains after the largest voucher; the price on the page has room for it. */
const ENTERED_PERCENT = 90;

export type Send = (as: Visitor, method: Method, path: string, body?: object) => Promise<ApiResponse>;
/** Sends what the shop has to accept. */
export const strictly =
  (shop: ShopUnderTest): Send =>
  async (as, method, path, body) => {
    const answer = await shop.quietly(as, method, path, { body });
    if (answer.status >= 400) throw new Error(`${method} ${path}: ${answer.status} ${JSON.stringify(answer.body)}`);
    return answer;
  };

/** The six digits of a sign-up mail. */
export const codeIn = (mail: string): string => {
  const code = /(?<![#\w])\d{6}(?!\w)/.exec(mail)?.[0];
  if (code === undefined) throw new Error('The mail has no code of six digits.');
  return code;
};

/** Adds a model that is for sale as soon as there is one in stock. */
export const addModel = async (
  send: Send,
  categoryId: number,
  { name, sku, priceVnd }: Readonly<{ name: string; sku: string; priceVnd: number }>,
): Promise<number> => {
  const imageUrl = `${STORE_URL}/icons/icon-512.png`;
  const sellingPriceVnd = (priceVnd * ENTERED_PERCENT) / 100;
  const added = await send('admin', 'POST', '/api/admin/products', {
    ...{ name, sku, modelCode: sku, brandName: 'Hãng thử', scale: '1/100', categoryId },
    ...{ imageUrl, images: [imageUrl], sellingPriceVnd, importPriceVnd: priceVnd / 2, isArchived: false },
    packaging: { weightGram: 600, lengthCm: 28, widthCm: 20, heightCm: 9 },
  });
  const productId = added.number('id');
  await send('admin', 'POST', `/api/admin/products/${productId}/ownership`, {
    ...{ ownershipVerified: true, reference: 'ACCEPTANCE-OWNERSHIP' },
  });
  return productId;
};

/** What an owner sets up before the first sale: goods, a carton to send them in and the approved rule for holds. */
const openForTrade = async (send: Send): Promise<void> => {
  const categoryId = (await send('admin', 'POST', '/api/admin/categories', { name: 'Mô hình thử' })).number('id');
  for (const model of Object.values(MODELS)) {
    const productId = await addModel(send, categoryId, model);
    await send('admin', 'POST', '/api/admin/stock-adjustments', {
      ...{ items: [{ productId, expectedStock: 0 }], correction: { mode: 'set', value: STOCK } },
      ...{ reason: 'count', note: 'Kiểm kho trước khi chạy kiểm thử' },
    });
  }
  await send('admin', 'PUT', '/api/admin/shipping/cartons', {
    ...{ code: 'THU', name: 'Thùng thử', tareWeightGram: 300, costVnd: 8000, maxLoadGram: 15_000 },
    ...{ innerLengthCm: 40, innerWidthCm: 30, innerHeightCm: 20 },
    ...{ outerLengthCm: 41, outerWidthCm: 31, outerHeightCm: 21 },
  });
  await send('admin', 'PUT', '/api/admin/shipping/origin', {
    ...{ address: '9 Đường Mẫu', communeName: 'Phường Sài Gòn', provinceName: 'Thành phố Hồ Chí Minh' },
    ...{ warehouseCode: 'KHO01', defaultPackage: { lengthCm: 30, widthCm: 20, heightCm: 15, weightGram: 1200 } },
  });
  const approve = (service: string, settings: object) =>
    send('admin', 'POST', `/api/admin/policies/${service}/approval`, {
      ...{ settings, expectedVersion: 0, isConfirmed: true, reason: 'Chỉ dùng cho kiểm thử' },
    });
  await approve('reservation', {
    ...{ priceBasis: 'net_merchandise', dayCutoff: 'elapsed_24h', extensionMode: 'original_start_tiers' },
    ruleVersion: HOLD_RULE_VERSION,
  });
  await approve('loyalty', {
    rewardTable: 'source_shared_v1',
    stacking: 'v6.2',
    refundRounding: 'cumulative_net',
    lifetimeRefund: 'reverse_earned',
    voucherExpiryDays: 30,
    returnControlDays: 30,
  });
  await approve('buyback', { inboundCod: 'not_supported' });
};

const register = async (shop: ShopUnderTest, send: Send, account: Account): Promise<void> => {
  const { email, password } = ACCOUNTS[account];
  await send('guest', 'POST', '/api/auth/register/request-otp', { email });
  const otp = codeIn(await shop.lastMailTo(email));
  const verified = await send('guest', 'POST', '/api/auth/register/verify-otp', { email, otp });
  await send('guest', 'POST', '/api/auth/register', {
    ...{ registrationToken: verified.text('registrationToken'), password, gender: 'F' },
    ...{ firstName: 'Kiểm Thử', lastName: 'Khách', phone: '0901234567', address: '12 Lê Lợi' },
  });
};

/** Employees are customers whom the owner gave a role. */
const employ = async (shop: ShopUnderTest, send: Send, account: Account, role: 'ADMIN' | 'STAFF'): Promise<number> => {
  await register(shop, send, account);
  const { email } = ACCOUNTS[account];
  const userId = (await send('admin', 'GET', `/api/admin/users?q=${email}`)).number('items.0.id');
  await send('admin', 'PUT', `/api/admin/users/${userId}/role`, { role });
  return userId;
};

/** An order that the customer paid by a transfer of their own. */
export const placePaidOrder = async (
  shop: ShopUnderTest,
  account: Account,
  model: keyof typeof MODELS,
): Promise<number> => {
  const send = strictly(shop);
  const purchase = { sku: MODELS[model].sku, key: randomUUID(), plan: 'full', as: account } as const;
  const orderId = (await send(account, 'POST', '/api/orders', await checkoutBody(shop, purchase))).number('orderId');
  const order = await send('admin', 'GET', `/api/admin/orders/${orderId}`);
  await send('admin', 'POST', `/api/admin/orders/${orderId}/prepayments`, {
    ...{ kind: 'receipt', amountVnd: order.number('upfrontDueVnd'), externalReference: `ACCEPTANCE-${orderId}` },
    ...{ moneyVerified: true, reason: 'Khách chuyển khoản' },
  });
  return orderId;
};

export const madeUpShop = (): ShopUnderTest =>
  new ShopUnderTest({ baseUrl: STORE_URL, outsideUrl: OUTSIDE_URL, server: 'new', startedAt: new Date() });

const START_LIMIT_MS = 120_000;
/** The pages, the api and its worker start side by side, each in its own time. */
const isOpen = async (path: string): Promise<boolean> =>
  fetch(`${STORE_URL}${path}`).then(
    ({ ok }) => ok,
    () => false,
  );
const untilOpen = async (): Promise<void> => {
  const deadline = Date.now() + START_LIMIT_MS;
  for (const path of ['/api/health/ready', '/vi'])
    while (!(await isOpen(path))) {
      if (Date.now() > deadline) throw new Error(`${STORE_URL}${path} does not answer.`);
      await setTimeout(500);
    }
};

/** Opens a shop that just started: goods, rules, employees, and customers who can send back an order. */
// eslint-disable-next-line no-restricted-syntax -- Playwright reads the default export.
export default async (): Promise<void> => {
  await untilOpen();
  const shop = madeUpShop();
  const send = strictly(shop);
  await shop.signIn('admin');
  await openForTrade(send);
  for (const account of Object.values(CUSTOMERS)) {
    await register(shop, send, account);
    await shop.signIn(account);
    await deliver(shop, await placePaidOrder(shop, account, 'returned'), 'admin');
  }
  await employ(shop, send, 'staff', 'STAFF');
  const finance = await employ(shop, send, 'finance', 'ADMIN');
  await send('admin', 'POST', `/api/admin/commerce/access/${finance}`, {
    ...{ scopes: ['finance', 'compliance'], reason: 'Người duyệt thứ hai' },
  });
  await saveAdminSessions();
};
