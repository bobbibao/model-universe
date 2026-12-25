import { ACCOUNTS } from '../../src/shop/environment.ts';
import { ADMIN_PAGES, continueAs } from './admin-session.ts';
import { expect, expectToFit, open, test } from '../test.ts';
import { expectAccess, expectShopAccess } from './expect-access.ts';
import { customerOf, MODELS } from './made-up-shop.ts';

const PUBLIC_PAGES = [
  ...['', '/cua-hang', '/cua-hang?q=khong-co', `/san-pham/${MODELS.bought.slug}`, '/uu-dai', '/huong-dan'],
  ...['/services', '/services/sell', '/services/loyalty', '/services/partner', '/about', '/contact', '/cart'],
  ...['/auth/signin', '/auth/signup', '/auth/forgot-password', '/auth/reset-password'],
];
const ACCOUNT_PAGES = [
  ...['/user-profile', '/order-history', '/reservations', '/wishlist', '/account/addresses', '/account/notifications'],
  ...['/services/pawn', '/services/trade?tab=new', '/services?tab=history'],
];

// What fades in is measured at its end.
test.use({ contextOptions: { reducedMotion: 'reduce' } });

test('public pages have no barrier that a machine finds', async ({ page }) => {
  test.setTimeout(240_000);
  for (const locale of ['vi', 'en'])
    for (const path of PUBLIC_PAGES) {
      await open(page, `/${locale}${path}`);
      await expectShopAccess(page, `/${locale}${path}`);
    }
});

test('nor do the pages of an account, an order and a form', async ({ page }, { project }) => {
  test.setTimeout(180_000);
  const main = page.getByRole('main');
  const answer = await page.request.post('/api/v1/auth/login', { data: ACCOUNTS[customerOf(project.name)] });
  expect(answer.status()).toBe(200);
  for (const path of ACCOUNT_PAGES) {
    await open(page, `/vi${path}`);
    // The content follows the page.
    await expect(main.getByText(/^Đang tải/)).toHaveCount(0);
    await expectShopAccess(page, path);
    await expectToFit(page, path);
  }

  await open(page, '/vi/order-history');
  const order = main.getByRole('article').filter({ hasText: MODELS.returned.name });
  await order.getByRole('button', { name: 'Xem chi tiết' }).click();
  await expect(order.getByRole('button', { name: 'Gửi yêu cầu hỗ trợ' })).toBeVisible();
  await expectShopAccess(page, 'an order');
  await open(page, '/vi/account/addresses');
  await main
    .getByRole('button', { name: /^Thêm địa chỉ/ })
    .first()
    .click();
  await expectShopAccess(page, 'the form of an address');
});

test('forms say what is wrong without a barrier', async ({ page }) => {
  for (const [path, button] of [
    ['/vi/auth/signin', 'Đăng nhập'],
    ['/vi/auth/signup', 'Gửi mã OTP'],
    ['/vi/contact', 'Gửi tin nhắn'],
  ] as const) {
    await open(page, path);
    await page.getByRole('main').getByRole('button', { name: button, exact: true }).click();
    await expect(page.getByRole('main').locator('[aria-invalid=true]').first()).toBeVisible();
    await expectShopAccess(page, `${path} with mistakes`);
  }
});

test.describe('the admin site', () => {
  test.beforeEach(({ context }) => continueAs(context, 'finance'));

  for (const mode of ['light', 'dark'] as const)
    test(`has no barrier either, ${mode}`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.addInitScript(`localStorage.setItem('color-theme', JSON.stringify('${mode}'))`);
      for (const path of ADMIN_PAGES) {
        await open(page, `/admin/${path}`);
        await expectAccess(page, `/admin/${path}, ${mode}`);
      }
      // One record of a kind, behind the first link of its list.
      for (const path of ['products', 'customers']) {
        await open(page, `/admin/${path}`);
        await page.getByRole('main').getByRole('table').getByRole('link').first().click();
        await expect(page).toHaveURL(new RegExp(`/admin/${path}/\\d+`));
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expectAccess(page, `one of /admin/${path}, ${mode}`);
      }
    });
});

test('nothing moves by itself for a visitor who asks for less motion', async ({ browser }, { project }) => {
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    const context = await browser.newContext({ viewport: project.use.viewport ?? null, reducedMotion });
    const page = await context.newPage();
    await open(page, '/vi');
    const moving = page.locator('.carousel.is-autoplay');
    if (reducedMotion === 'reduce') await expect(moving).toHaveCount(0);
    else await expect(moving.first()).toBeAttached();
    await context.close();
  }
});
