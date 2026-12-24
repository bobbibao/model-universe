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
  await page.getByRole('main').getByRole('button', { name: 'Thêm vào giỏ', exact: true }).click();
  await expect(page.getByText('Đã thêm vào giỏ hàng', { exact: true }).first()).toBeVisible();
};

test('every public page opens, in both languages', async ({ page }) => {
  test.setTimeout(180_000);
  for (const locale of ['vi', 'en']) for (const path of PUBLIC_PAGES) await open(page, `/${locale}${path}`);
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
  await page.getByRole('main').getByRole('button', { name: 'Thêm vào giỏ', exact: true }).click();

  await open(page, '/vi/cart');
  const bag = page.getByRole('main');
  await expect(bag.getByText('Tiền hàng (2 mô hình)')).toBeVisible();
  await expect(bag).toContainText(`${(2 * priceVnd).toLocaleString('vi-VN')} ₫`);
  await expect(bag.getByRole('link', { name: 'Đăng nhập để đặt hàng' })).toBeVisible();
});

test('a visitor signs up with the code of the mail and signs in', async ({ page }, { project }) => {
  const email = `moi-${project.name}@test.example`;
  await open(page, '/vi/auth/signup');
  const form = page.getByRole('main');
  await form.getByLabel(/^Email/).fill(email);
  await form.getByRole('button', { name: 'Gửi mã xác thực' }).click();
  await form.getByLabel(/^Mã xác thực/).fill(codeIn(await lastMailTo(page.request, email)));
  await form.getByRole('button', { name: 'Xác thực' }).click();
  await form.getByLabel(/^Họ/).fill('Khách');
  await form.getByLabel(/^Tên/).fill('Mới');
  await form.getByRole('combobox').click();
  await page.getByRole('option', { name: 'Nữ' }).click();
  await form.getByLabel(/^Số điện thoại/).fill('0900 000 001');
  await form.getByLabel(/^Địa chỉ/).fill('1 Đường Thử, Quận 1');
  await form.getByLabel(/^Mật khẩu/).fill(ACCOUNTS.customer.password);
  await form.getByLabel(/^Nhập lại/).fill(ACCOUNTS.customer.password);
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
  await bag.getByLabel(/^Tên người nhận/).fill('Khách Kiểm Thử');
  await bag.getByLabel(/^Số điện thoại/).fill('0901234567');
  await bag.getByRole('combobox', { name: /Tỉnh/ }).click();
  await page.getByRole('option', { name: 'Thành phố Hồ Chí Minh' }).click();
  await bag.getByRole('combobox', { name: /Phường/ }).click();
  await page.getByRole('option', { name: 'Phường Sài Gòn' }).click();
  await bag.getByLabel(/^Số nhà/).fill('12 Lê Lợi');
  await bag.getByRole('button', { name: 'Lưu địa chỉ' }).click();
  await page.getByRole('button', { name: 'Đặt đơn, chuyển khoản sau' }).click();

  await expect(page).toHaveURL(/\/vi\/thank-you\?orderId=\d+$/);
  const code = `MU${new URL(page.url()).searchParams.get('orderId') ?? ''}`;
  await expect(page.getByRole('main')).toContainText(code);
  await expect(page.getByRole('main')).toContainText('000000000000');

  await open(page, '/vi/order-history');
  await page
    .getByRole('main')
    .getByRole('link', { name: new RegExp(`${code}$`) })
    .click();
  const order = page.getByRole('main');
  await order.getByRole('button', { name: 'Hủy đơn hàng' }).click();
  const question = page.getByRole('alertdialog', { name: `Hủy đơn ${code}?` });
  await question.getByRole('radio', { name: 'Đặt trùng đơn' }).check();
  await question.getByRole('button', { name: 'Hủy đơn', exact: true }).click();
  await expect(order.getByText('Đã hủy', { exact: true }).first()).toBeVisible();
  await expect(order).toContainText('Lý do: Đặt trùng đơn.');
});

test('a customer asks for a return of a delivered order', async ({ page }, { project }) => {
  await signIn(page, project.name);
  await open(page, '/vi/order-history');
  const order = page.getByRole('main');
  await order
    .getByRole('listitem')
    .filter({ hasText: MODELS.returned.name })
    .getByRole('link', { name: /MU\d+$/ })
    .click();
  await order.getByRole('button', { name: 'Gửi yêu cầu đổi trả' }).click();
  const form = page.getByRole('dialog');
  await form.getByRole('button', { name: `Thêm một: ${MODELS.returned.name}` }).click();
  await form.getByRole('combobox').first().click();
  await page.getByRole('option', { name: 'Hư hỏng khi vận chuyển' }).click();
  await form.getByRole('button', { name: 'Gửi yêu cầu' }).click();
  await expect(form).toContainText('Hãy tải lên video mở hộp cho thấy vấn đề.');
  const { name, type: mimeType } = video();
  await form
    .locator('input[type=file]')
    .setInputFiles({ name, mimeType, buffer: Buffer.from(await video().arrayBuffer()) });
  await expect(form).toContainText(name);
  await form.getByRole('button', { name: 'Gửi yêu cầu' }).click();
  await expect(form).toBeHidden();
  await expect(order.getByText('Chờ shop kiểm tra').first()).toBeVisible();
});

test('a customer holds a model with a deposit', async ({ page }, { project }) => {
  await signIn(page, project.name);
  await open(page, pathOf('held'));
  await page.getByRole('main').getByRole('link', { name: 'Đặt cọc giữ hàng' }).click();
  const request = page.getByRole('main');
  await expect(request).toContainText(MODELS.held.name);
  await request.getByRole('checkbox', { name: 'Tôi đã đọc và đồng ý với điều khoản giữ hàng.' }).check();
  await request.getByRole('button', { name: 'Tạo yêu cầu giữ hàng' }).click();
  await expect(request.getByText('Chờ tiền cọc').first()).toBeVisible();
  await expect(request.getByText('Chuyển khoản cho shop')).toBeVisible();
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
