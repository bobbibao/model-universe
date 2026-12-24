import { randomUUID } from 'node:crypto';
import { type Method } from '../../src/recording/api-client.ts';
import { type ApiResponse } from '../../src/recording/api-response.ts';
import { type Account, ShopUnderTest, type Visitor } from '../../src/recording/shop-under-test.ts';
import { checkoutBody, deliver } from '../../src/scenarios/fixtures.ts';
import { ACCOUNTS } from '../../src/shop/environment.ts';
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
const STOCK = 20;
/** What the owner enters is what remains after the largest voucher; the price on the page has room for it. */
const ENTERED_PERCENT = 90;

type Send = (as: Visitor, method: Method, path: string, body?: object) => Promise<ApiResponse>;
/** Sends what the shop has to accept. */
const strictly =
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

/** What an owner sets up before the first sale: goods, a carton to send them in and the approved rule for holds. */
const openForTrade = async (send: Send): Promise<void> => {
  const categoryId = (await send('admin', 'POST', '/api/admin/categories', { name: 'Mô hình thử' })).number('id');
  for (const { name, sku, priceVnd } of Object.values(MODELS)) {
    const imageUrl = `${STORE_URL}/icons/icon-512.png`;
    const sellingPriceVnd = (priceVnd * ENTERED_PERCENT) / 100;
    const added = await send('admin', 'POST', '/api/admin/products', {
      ...{ name, sku, modelCode: sku, brandName: 'Hãng thử', scale: '1/100', categoryId },
      ...{ imageUrl, images: [imageUrl], sellingPriceVnd, importPriceVnd: priceVnd / 2, isArchived: false },
      packaging: { weightGram: 600, lengthCm: 28, widthCm: 20, heightCm: 9 },
    });
    const productId = added.number('id');
    await send('admin', 'POST', '/api/admin/stock-adjustments', {
      ...{ items: [{ productId, expectedStock: 0 }], correction: { mode: 'set', value: STOCK } },
      ...{ reason: 'count', note: 'Kiểm kho trước khi chạy kiểm thử' },
    });
    await send('admin', 'POST', `/api/admin/products/${productId}/ownership`, {
      ...{ ownershipVerified: true, reference: 'ACCEPTANCE-OWNERSHIP' },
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
  await send('admin', 'POST', '/api/admin/policies/reservation/approval', {
    settings: {
      ...{ priceBasis: 'net_merchandise', dayCutoff: 'elapsed_24h', extensionMode: 'original_start_tiers' },
      ruleVersion: 'hold-deposit-2026-10-28',
    },
    ...{ expectedVersion: 0, isConfirmed: true, reason: 'Chỉ dùng cho kiểm thử' },
  });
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
  await shop.signIn(account);
};

/** An order that the customer paid by a transfer of their own and the carrier delivered. */
const deliverOrder = async (shop: ShopUnderTest, send: Send, account: Account): Promise<void> => {
  const purchase = { sku: MODELS.returned.sku, key: randomUUID(), plan: 'full', as: account } as const;
  const orderId = (await send(account, 'POST', '/api/orders', await checkoutBody(shop, purchase))).number('orderId');
  const order = await send('admin', 'GET', `/api/admin/orders/${orderId}`);
  await send('admin', 'POST', `/api/admin/orders/${orderId}/prepayments`, {
    ...{ kind: 'receipt', amountVnd: order.number('upfrontDueVnd'), externalReference: `ACCEPTANCE-${orderId}` },
    ...{ moneyVerified: true, reason: 'Khách chuyển khoản' },
  });
  await deliver(shop, orderId, 'admin');
};

/** Opens a shop that `pnpm new-shop` just started: goods, rules, and customers who can send back an order. */
// eslint-disable-next-line no-restricted-syntax -- Playwright reads the default export.
export default async (): Promise<void> => {
  const shop = new ShopUnderTest({ baseUrl: STORE_URL, outsideUrl: OUTSIDE_URL, server: 'new', startedAt: new Date() });
  const send = strictly(shop);
  await shop.signIn('admin');
  await openForTrade(send);
  for (const account of Object.values(CUSTOMERS)) {
    await register(shop, send, account);
    await deliverOrder(shop, send, account);
  }
};
