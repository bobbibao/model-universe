import { type APIRequestContext, type Page } from '@playwright/test';
import { video } from '../../src/scenarios/fixtures.ts';
import { ACCOUNTS } from '../../src/shop/environment.ts';
import { expect, open, test } from '../test.ts';
import { codeIn, customerOf, MODELS } from './made-up-shop.ts';
import { OUTSIDE_URL } from './targets.ts';

const PUBLIC_PAGES = [
  '',
  '/cua-hang',
  '/uu-dai',
  '/huong-dan',
  '/services',
  '/services/sell',
  '/services/trade',
  '/services/pawn',
  '/services/partner',
  '/services/loyalty',
  '/services/reserve',
  '/about',
  '/contact',
  '/cart',
  '/auth/signin',
  '/auth/signup',
  '/auth/forgot-password',
];
const pathOf = (model: keyof typeof MODELS): string => `/vi/san-pham/${MODELS[model].slug}`;

const signIn = async (page: Page, width: string): Promise<void> => {
  const answer = await page.request.post('/api/v1/auth/login', { data: ACCOUNTS[customerOf(width)] });
  expect(answer.status(), `sign in on the ${width}`).toBe(200);
};

const lastMailTo = async (request: APIRequestContext, address: string): Promise<string> => {
  const mails = async () =>
    (await (await request.get(`${OUTSIDE_URL}/mail`, { params: { to: address } })).json()) as { text: string }[];
  await expect.poll(async () => (await mails()).length, `a mail to ${address}`).toBeGreaterThan(0);
  return (await mails()).at(-1)?.text ?? '';
};

const putInBag = async (page: Page, model: keyof typeof MODELS): Promise<void> => {
  await open(page, pathOf(model));
  await page.getByRole('main').getByRole('button', { name: 'Thêm vào giỏ hàng' }).click();
  await expect(page.getByText('Đã thêm vào giỏ hàng', { exact: true }).first()).toBeVisible();
};

test('every public page opens, in both languages', async ({ page }) => {
  test.setTimeout(180_000);
  for (const locale of ['vi', 'en']) for (const path of PUBLIC_PAGES) await open(page, `/${locale}${path}`);
});

test('the server itself says that a page is not there', async ({ request }) => {
  for (const [path, title] of [
    ['/vi/khong-co-trang-nay', 'Không tìm thấy trang'],
    ['/en/services/nothing', 'Page not found'],
  ] as const) {
    const answer = await request.get(path);
    expect(answer.status(), path).toBe(404);
    expect(await answer.text(), path).toMatch(new RegExp(`<h1[^>]*>${title}</h1>`));
  }
});

test('a visitor finds a model and puts it into the bag', async ({ page }) => {
  const { name, priceVnd } = MODELS.bought;
  await open(page, '/vi/cua-hang');
  const search = page.getByRole('search');
  await search.getByRole('searchbox').fill('sao bang');
  await search.getByRole('searchbox').press('Enter');
  await expect(page).toHaveURL(/[?&]q=sao/);
  await page.getByRole('main').getByRole('link', { name, exact: true }).first().click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await page.getByRole('button', { name: 'Tăng số lượng' }).click();
  await page.getByRole('main').getByRole('button', { name: 'Thêm vào giỏ hàng' }).click();

  await open(page, '/vi/cart');
  const bag = page.getByRole('main');
  await expect(bag.getByRole('status', { name: `Số lượng ${name}` })).toHaveText('2');
  await expect(bag).toContainText(`${(2 * priceVnd).toLocaleString('vi-VN')} ₫`);
  await expect(bag.getByRole('link', { name: 'Đăng nhập để đặt hàng' })).toBeVisible();
});

/** On a slow phone the page can be read and typed in before its scripts are there. */
test('what a visitor types before the page is awake is not lost, and stays out of the address', async ({ page }) => {
  let wake = (): void => undefined;
  const awake = new Promise<void>((resolve) => {
    wake = resolve;
  });
  await page.route('**/_next/static/**/*.js*', async (route) => {
    await awake;
    await route.continue();
  });
  const words = page.getByRole('search').getByRole('searchbox');
  await page.goto('/vi/cua-hang', { waitUntil: 'commit' });
  await words.fill('sao bang');
  await words.press('Enter');
  await expect(page).toHaveURL(/[?&]q=sao/);

  await page.goto('/vi/contact', { waitUntil: 'commit' });
  const email = page.getByRole('main').locator('input[type=email]');
  await email.fill('khach@example.com');
  const sent = page.waitForRequest((request) => request.isNavigationRequest());
  await email.press('Enter');
  expect((await sent).url()).not.toContain('khach');

  await page.goto('/vi/cua-hang', { waitUntil: 'commit' });
  await words.fill('sao bang');
  wake();
  await page.waitForLoadState('networkidle');
  await words.press('Enter');
  await expect(page).toHaveURL(/[?&]q=sao/);
});

test('a visitor signs up with the code of the mail and signs in', async ({ page }, { project }) => {
  const email = `moi-${project.name}@test.example`;
  await open(page, '/vi/auth/signup');
  const form = page.getByRole('main');
  await form.getByLabel(/^Email/).fill(email);
  await form.getByRole('button', { name: 'Gửi mã OTP' }).click();
  await form.getByLabel(/^Mã OTP/).fill(codeIn(await lastMailTo(page.request, email)));
  await form.getByRole('button', { name: 'Xác thực' }).click();
  await form.getByLabel(/^Họ/).fill('Khách');
  await form.getByLabel(/^Tên/).fill('Mới');
  await form.getByRole('combobox').selectOption({ label: 'Nữ' });
  await form.getByLabel(/^Số điện thoại/).fill('0900 000 001');
  await form.getByLabel(/^Địa chỉ/).fill('1 Đường Thử, Quận 1');
  await form.getByLabel(/^Mật khẩu/).fill(ACCOUNTS.customer.password);
  await form.getByLabel(/^Nhập lại/).fill(ACCOUNTS.customer.password);
  await form.getByLabel(/^Nhập lại/).blur();
  await form.getByRole('button', { name: 'Hoàn tất đăng ký' }).click();
  await expect(page).toHaveURL(/\/auth\/signin/);
  await form.getByLabel(/^Email/).fill(email);
  await form.getByLabel(/^Mật khẩu/).fill(ACCOUNTS.customer.password);
  await form.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).not.toHaveURL(/signin/);
  await open(page, '/vi/user-profile');
  await expect(page.getByRole('main')).toContainText(email);
});

test('a customer orders, pays by a transfer by hand, and cancels the order', async ({ page }, { project }) => {
  await signIn(page, project.name);
  await putInBag(page, 'bought');
  await open(page, '/vi/cart');
  const bag = page.getByRole('main');
  // The first order asks for an address, which the account keeps.
  await bag.getByLabel(/^Họ tên người nhận/).fill('Khách Kiểm Thử');
  await bag.getByLabel(/^Số điện thoại/).fill('0901234567');
  await bag.getByRole('combobox', { name: /Tỉnh/ }).click();
  await bag.getByRole('button', { name: 'Thành phố Hồ Chí Minh' }).click();
  await bag.getByRole('combobox', { name: /Phường/ }).click();
  await bag.getByRole('button', { name: 'Phường Sài Gòn' }).click();
  await bag.getByLabel(/^Số nhà/).fill('12 Lê Lợi');
  // The bars at the bottom of a phone are away while somebody types.
  await bag.getByLabel(/^Số nhà/).blur();
  await page.getByRole('button', { name: 'Kiểm tra đơn hàng' }).filter({ visible: true }).click();
  await page.getByRole('dialog', { name: 'Xác nhận đặt hàng' }).getByRole('button', { name: 'Đặt hàng' }).click();

  await expect(page).toHaveURL(/\/vi\/thank-you\?orderId=\d+$/);
  const code = `MU${new URL(page.url()).searchParams.get('orderId') ?? ''}`;
  await expect(page.getByRole('main')).toContainText(code);
  await expect(page.getByRole('main')).toContainText('000000000000');

  await open(page, '/vi/order-history');
  const order = page.getByRole('article').filter({ has: page.getByText(`Đơn ${code}`, { exact: true }) });
  await order.getByRole('button', { name: 'Huỷ đơn hàng' }).click();
  const question = page.getByRole('dialog', { name: new RegExp(`${code}\\b`) });
  await question.getByRole('radio', { name: 'Đặt trùng đơn' }).check();
  await question.getByRole('button', { name: 'Xác nhận huỷ' }).click();
  await expect(order.getByText('Đã huỷ', { exact: true })).toBeVisible();
  await order.getByRole('button', { name: 'Xem chi tiết' }).click();
  await expect(order).toContainText('Lý do: Đặt trùng đơn');
});

test('a customer asks for a return of a delivered order', async ({ page }, { project }) => {
  await signIn(page, project.name);
  await open(page, '/vi/order-history');
  const order = page.getByRole('article').filter({ hasText: MODELS.returned.name });
  await order.getByRole('button', { name: 'Xem chi tiết' }).click();
  await order.getByRole('button', { name: 'Gửi yêu cầu hỗ trợ' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel(/^Số lượng/).selectOption('1');
  await form.getByLabel('Lý do').selectOption({ label: 'Hư hỏng khi vận chuyển' });
  await form.getByRole('button', { name: 'Gửi', exact: true }).click();
  await expect(form).toContainText('Vui lòng tải lên video mở hàng cho thấy lỗi.');
  const { name, type: mimeType } = video();
  await form
    .locator('input[type=file]')
    .setInputFiles({ name, mimeType, buffer: Buffer.from(await video().arrayBuffer()) });
  await expect(form).toContainText(name);
  await form.getByRole('button', { name: 'Gửi', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(order.getByText('Trả hàng: chờ shop kiểm tra')).toBeVisible();
});

test('a customer holds a model with a deposit', async ({ page }, { project }) => {
  await signIn(page, project.name);
  await open(page, pathOf('held'));
  await page
    .getByRole('main')
    .getByRole('button', { name: /^Đặt cọc giữ hàng/ })
    .click();
  const terms = page.getByRole('dialog');
  await expect(terms).toContainText(MODELS.held.name);
  await terms.getByRole('checkbox').check();
  await terms.getByRole('button', { name: 'Tạo yêu cầu giữ hàng' }).click();
  const request = page.getByRole('main');
  await expect(request).toContainText(MODELS.held.name);
  await expect(request).toContainText('000000000000');
});

test('a visitor writes to the shop', async ({ page }) => {
  await open(page, '/vi/contact');
  const form = page.getByRole('region', { name: 'Gửi tin nhắn' });
  await form.getByLabel(/^Họ tên/).fill('Khách Kiểm Thử');
  await form.getByLabel(/^Email/).fill('khach@test.example');
  await form.getByLabel(/^Nội dung/).fill('Shop còn mẫu này màu xanh không?');
  await form.getByRole('button', { name: 'Gửi tin nhắn' }).click();
  await expect(form.getByRole('status')).toBeVisible();
});
