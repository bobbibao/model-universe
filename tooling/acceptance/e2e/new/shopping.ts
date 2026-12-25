import { type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { ACCOUNTS } from '../../src/shop/environment.ts';
import { expect, open } from '../test.ts';
import { codeIn, customerOf, MODELS } from './made-up-shop.ts';
import { OUTSIDE_URL } from './targets.ts';

/** What a visitor does on the storefront in more than one flow. */

export const pathOf = (model: keyof typeof MODELS): string => `/vi/san-pham/${MODELS[model].slug}`;

export const lastMailTo = async (request: APIRequestContext, address: string): Promise<string> => {
  const mails = async () =>
    (await (await request.get(`${OUTSIDE_URL}/mail`, { params: { to: address } })).json()) as { text: string }[];
  await expect.poll(async () => (await mails()).length, `a mail to ${address}`).toBeGreaterThan(0);
  return (await mails()).at(-1)?.text ?? '';
};

/** Signs in as the made-up customer of this width. */
export const signIn = async (page: Page, width: string): Promise<void> => {
  const answer = await page.request.post('/api/v1/auth/login', { data: ACCOUNTS[customerOf(width)] });
  expect(answer.status(), `sign in on the ${width}`).toBe(200);
};

/** Signs up with the code of the mail and signs in. */
export const signUp = async (page: Page, email: string): Promise<void> => {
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
};

export const putInBag = async (page: Page, path: string): Promise<void> => {
  await open(page, path);
  await page.getByRole('main').getByRole('button', { name: 'Thêm vào giỏ hàng' }).click();
  await expect(page.getByText('Đã thêm vào giỏ hàng', { exact: true }).first()).toBeVisible();
};

/** The first order asks for an address, which the account keeps. */
export const fillAddress = async (bag: Locator): Promise<void> => {
  await bag.getByLabel(/^Họ tên người nhận/).fill('Khách Kiểm Thử');
  await bag.getByLabel(/^Số điện thoại/).fill('0901234567');
  await bag.getByRole('combobox', { name: /Tỉnh/ }).click();
  await bag.getByRole('button', { name: 'Thành phố Hồ Chí Minh' }).click();
  await bag.getByRole('combobox', { name: /Phường/ }).click();
  await bag.getByRole('button', { name: 'Phường Sài Gòn' }).click();
  await bag.getByLabel(/^Số nhà/).fill('12 Lê Lợi');
  // The bars at the bottom of a phone are away while somebody types.
  await bag.getByLabel(/^Số nhà/).blur();
};

/** Orders what is in the bag and gives the number of the order. */
export const placeOrder = async (page: Page): Promise<number> => {
  await page.getByRole('button', { name: 'Kiểm tra đơn hàng' }).filter({ visible: true }).click();
  await page.getByRole('dialog', { name: 'Xác nhận đặt hàng' }).getByRole('button', { name: 'Đặt hàng' }).click();
  await expect(page).toHaveURL(/\/vi\/thank-you\?orderId=\d+$/);
  return Number(new URL(page.url()).searchParams.get('orderId'));
};

export const orderCard = (page: Page, orderId: number): Locator =>
  page.getByRole('article').filter({ has: page.getByText(`Đơn MU${orderId}`, { exact: true }) });
