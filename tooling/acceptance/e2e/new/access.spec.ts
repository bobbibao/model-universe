import { type Page } from '@playwright/test';
import axe from 'axe-core';
import { ACCOUNTS } from '../../src/shop/environment.ts';
import { expect, expectToFit, open, test } from '../test.ts';
import { customerOf, MODELS } from './made-up-shop.ts';

/** What a machine can tell about WCAG 2.2 AA. The order of the keyboard and the words are checked by people. */
const RULES = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const FIND_BARRIERS = `axe.run(document, { runOnly: ${JSON.stringify(RULES)}, resultTypes: ['violations'] }).then(
  ({ violations }) => violations.flatMap(({ id, nodes }) =>
    nodes.map(({ target, failureSummary }) => [id, target.join(' '), failureSummary].join(' | '))))`;

/** Every barrier of a run is listed, not only the first. */
const expectAccess = async (page: Page, place: string): Promise<void> => {
  await page.evaluate(axe.source);
  expect.soft(await page.evaluate<string[]>(FIND_BARRIERS), place).toEqual([]);
};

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
      await expectAccess(page, `/${locale}${path}`);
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
    await expectAccess(page, path);
    // So does the number of unread notices.
    if (path.startsWith('/account/')) await expect(main.getByText('chưa đọc').first()).toBeAttached();
    await expectToFit(page, path);
  }

  await open(page, '/vi/order-history');
  await main
    .getByRole('listitem')
    .filter({ hasText: MODELS.returned.name })
    .getByRole('link', { name: /MU\d+$/ })
    .click();
  await expect(main.getByRole('heading', { level: 2, name: /^Đơn MU/ })).toBeVisible();
  await expectAccess(page, 'an order');
  await open(page, '/vi/account/addresses');
  await main
    .getByRole('button', { name: /^Thêm địa chỉ/ })
    .first()
    .click();
  await expectAccess(page, 'the form of an address');
});

test('forms say what is wrong without a barrier', async ({ page }) => {
  for (const [path, button] of [
    ['/vi/auth/signin', 'Đăng nhập'],
    ['/vi/auth/signup', 'Gửi mã xác thực'],
    ['/vi/contact', 'Gửi tin nhắn'],
  ] as const) {
    await open(page, path);
    await page.getByRole('main').getByRole('button', { name: button, exact: true }).click();
    await expect(page.getByRole('main').getByRole('alert').first()).toBeVisible();
    await expectAccess(page, `${path} with mistakes`);
  }
});

test('a visitor stops everything that moves by itself, for good', async ({ browser }, { project }) => {
  const context = await browser.newContext({ viewport: project.use.viewport ?? null, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  await open(page, '/vi');
  const moving = page.locator('[data-autoplay=true]');
  await expect(moving.first()).toBeAttached();
  await page.getByRole('button', { name: 'Dừng chuyển động' }).click();
  await expect(moving).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Cho chuyển động tiếp' })).toBeVisible();
  await expect(moving).toHaveCount(0);
  await context.close();
});
