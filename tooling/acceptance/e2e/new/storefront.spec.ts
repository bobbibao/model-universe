import { expect, open, test } from '../test.ts';
import { MODELS } from './made-up-shop.ts';
import { fillAddress, orderCard, pathOf, placeOrder, putInBag, signIn, signUp } from './shopping.ts';

const PUBLIC_PAGES = [
  '',
  '/cua-hang',
  '/do-le',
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

test('the email a visitor comes with is in the field before the page is awake', async ({ page }) => {
  await page.route('**/_next/static/**/*.js*', (route) => route.abort());
  for (const path of ['signin', 'forgot-password']) {
    await page.goto(`/vi/auth/${path}?email=khach%40test.example`, { waitUntil: 'commit' });
    await expect(page.getByRole('main').getByLabel(/^Email/), path).toHaveValue('khach@test.example');
  }
});

test('a visitor signs up with the code of the mail and signs in', async ({ page }, { project }) => {
  const email = `moi-${project.name}@test.example`;
  await signUp(page, email);
  await open(page, '/vi/user-profile');
  await expect(page.getByRole('main')).toContainText(email);
});

test('a customer orders, pays by a transfer by hand, and cancels the order', async ({ page }, { project }) => {
  await signIn(page, project.name);
  await putInBag(page, pathOf('bought'));
  await open(page, '/vi/cart');
  await fillAddress(page.getByRole('main'));
  const orderId = await placeOrder(page);
  const code = `MU${orderId}`;
  await expect(page.getByRole('main')).toContainText(code);
  await expect(page.getByRole('main')).toContainText('000000000000');

  await open(page, '/vi/order-history');
  const order = orderCard(page, orderId);
  await order.getByRole('button', { name: 'Huỷ đơn hàng' }).click();
  const question = page.getByRole('dialog', { name: new RegExp(`${code}\\b`) });
  await question.getByRole('radio', { name: 'Đặt trùng đơn' }).check();
  await question.getByRole('button', { name: 'Xác nhận huỷ' }).click();
  await expect(order.getByText('Đã huỷ', { exact: true })).toBeVisible();
  await order.getByRole('button', { name: 'Xem chi tiết' }).click();
  await expect(order).toContainText('Lý do: Đặt trùng đơn');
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
