import { signInToAdmin } from '../../src/recording/admin-sign-in.ts';
import { STORE_URL } from '../targets.ts';
import { expect, open, test } from '../test.ts';

/** The rows of apps/server/test/database/load/made-up-shop.sql, loaded into the platform. */
const password = process.env.REHEARSAL_PASSWORD ?? '';
const MEDIA_URL = process.env.MEDIA_URL ?? '';

test('an old customer signs in with the old password and finds orders, points and addresses', async ({ page }) => {
  await page.goto('/vi/auth/signin');
  await page.getByRole('textbox', { name: 'Email' }).fill('old-customer@test.example');
  await page.getByLabel(/^Mật khẩu/).fill(password);
  await page.locator('main form button[type=submit]').click();
  await expect(page).not.toHaveURL(/signin/);

  await open(page, '/vi/order-history');
  const main = page.getByRole('main');
  await expect(main.getByText('MU1', { exact: false }).first()).toBeVisible();
  await expect(main.getByText('MU2', { exact: false }).first()).toBeVisible();
  await open(page, '/vi/user-profile');
  await expect(main.getByText('1.234').first()).toBeVisible();
  await open(page, '/vi/account/addresses');
  await expect(main.getByText('1 Đường Cũ').first()).toBeVisible();
  await open(page, '/vi/reservations');
  await expect(main.getByText('Mô hình thử 1').first()).toBeVisible();
});

test('an old picture is at the media host, also under its old address', async ({ request }) => {
  const moved = await request.get('/uploads/products/p1.webp', { maxRedirects: 0 });
  expect([moved.status(), moved.headers().location]).toEqual([301, `${MEDIA_URL}/uploads/products/p1.webp`]);
  const picture = await request.get(`${MEDIA_URL}/uploads/products/p1.webp`);
  expect([picture.status(), (await picture.body()).length]).toEqual([200, 150_012]);
});

test('an admin opens the old orders, holds, pawns and refunds', async ({ page, context }, { project }) => {
  // An authenticator app is set up once.
  test.skip(project.name !== 'desktop', 'the owner works at a desk');
  const client = await signInToAdmin(STORE_URL, { email: 'old-admin@test.example', password }, new Date());
  const lines = client.listCookies().map(({ name, value }) => `${name}=${value}; Path=/; Secure; SameSite=Strict`);
  await context.addInitScript(`for (const line of ${JSON.stringify(lines)}) document.cookie = line;`);
  const main = page.getByRole('main');
  await open(page, '/admin/orders/1');
  await expect(main).toContainText('Trần Lan2');
  await open(page, '/admin/orders/2');
  await expect(main).toContainText('50.000');
  await open(page, '/admin/reservations/1');
  await expect(main).toContainText('Mô hình thử 1');
  await open(page, '/admin/pawn/1');
  await expect(main).toContainText('Món cầm cố thử 1');
  await open(page, '/admin/finance/refunds');
  await expect(main).toContainText('Khách hủy đơn thử');
  for (const path of ['orders', 'reservations', 'pawn', 'customers', 'returns', 'finance'])
    await open(page, `/admin/${path}`);
});
