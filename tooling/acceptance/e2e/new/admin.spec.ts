import { type Page } from '@playwright/test';
import { runScenario } from '../../src/recording/run-scenario.ts';
import { type ShopUnderTest } from '../../src/recording/shop-under-test.ts';
import { buy, SKU } from '../../src/scenarios/fixtures.ts';
import { ADMIN_URL, OUTSIDE_URL, SERVER, STORE_URL } from '../targets.ts';
import { expect, open, test } from '../test.ts';
import { continueAs, resume } from './admin-session.ts';

const ADMIN_PAGES = [
  ...['dashboard', 'analytics', 'finance', 'finance/refunds', 'alerts', 'incidents', 'audit'],
  ...['products', 'products/create', 'products/report', 'products/conditions', 'categories', 'stock', 'suppliers'],
  ...['orders', 'orders/new', 'returns', 'reservations', 'shipping', 'shipping/print'],
  ...['customers', 'contacts', 'loyalty', 'coupons', 'recommendations'],
  ...['buyback', 'pawn', 'partners', 'partner-listings', 'commerce/policies'],
  ...['pricing', 'pricing/approvals', 'pricing/reconciliation', 'sales', 'marketing'],
];
const RULE_VERSION = 'hold-deposit-2026-10-28';

/** What customers did before somebody opens the admin site. */
const asCustomer = async (run: (shop: ShopUnderTest) => Promise<void>): Promise<void> => {
  await resume('admin');
  const scenario = { name: 'before the admin comes', visitors: ['admin' as const, 'customer' as const], run };
  const target = { baseUrl: STORE_URL, outsideUrl: OUTSIDE_URL, server: SERVER, startedAt: new Date() };
  const { stoppedBy } = await runScenario(scenario, target);
  expect(stoppedBy).toBeUndefined();
};

const unfold = (page: Page, title: string): Promise<void> => page.locator('summary', { hasText: title }).click();

test.describe('a guest', () => {
  test.use({ baseURL: ADMIN_URL });

  test('has to sign in, and learns nothing from a wrong password', async ({ page }) => {
    await page.goto('/admin/orders');
    await expect(page).toHaveURL(/\/admin\/login/);
    await page.getByRole('textbox', { name: 'Email' }).fill('admin@test.example');
    await page.getByLabel('Mật khẩu', { exact: true }).fill('not-the-password');
    await page.getByRole('button', { name: 'Đăng nhập' }).click();
    await expect(page.getByText(/không đúng/)).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/login/);
  });
});

test.describe('an admin trusted with money', () => {
  test.use({ baseURL: ADMIN_URL });
  test.beforeEach(({ context }) => continueAs(context, 'finance'));

  test('opens every page of the menu', async ({ page }) => {
    test.setTimeout(120_000);
    for (const path of ADMIN_PAGES) await open(page, `/admin/${path}`);
  });

  test('accepts a paid order and books its courier', async ({ page }, { project }) => {
    let orderId = 0;
    await asCustomer(async (shop) => {
      const key = `acceptance-new-${project.name}-${Date.now()}`;
      orderId = await buy(shop, 'customer', { sku: SKU.full, key, plan: 'full' });
      // Until then nobody knows how the order is packed.
      await shop.eventsHandled();
    });
    await open(page, `/admin/orders?q=MU${orderId}`);
    await page.getByRole('link', { name: `MU${orderId}` }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/orders/${orderId}$`));
    const order = page.getByRole('main');
    await expect(order).toContainText('1.582.000');
    await order.getByRole('button', { name: /^Tạo vận đơn cho/ }).click();
    await expect(order.getByText('Chờ lấy hàng').first()).toBeVisible();
    await expect(order).toContainText('SIM');
  });

  test('writes down the deposit of a hold and gives it more days', async ({ page }, { project }) => {
    let holdId = 0;
    await asCustomer(async (shop) => {
      const productId = await shop.productId(SKU.hold);
      const quote = await shop.post('customer', '/api/reservations/quote', { productId, quantity: 1 });
      const hold = await shop.post('customer', '/api/reservations', {
        ...{ productId, quantity: 1, termsAccepted: true, termsVersion: RULE_VERSION },
        ...{ expectedTotal: quote.number('total'), requestKey: `acceptance-new-hold-${project.name}-${Date.now()}` },
      });
      holdId = hold.number('id');
    });
    await open(page, '/admin/reservations');
    await page.getByRole('link', { name: `H${holdId}`, exact: true }).click();
    const hold = page.getByRole('main');
    await expect(hold.getByText('Chờ xác nhận tiền')).toBeVisible();
    await unfold(page, 'Ghi nhận tiền khách chuyển');
    await hold.getByLabel(/^Mã giao dịch ngân hàng/).fill(`FT-E2E-${project.name}-${Date.now()}`);
    await hold.getByLabel(/^Chứng từ ngân hàng/).fill('Sao kê thử, dòng 8');
    await hold.getByLabel(/^Thông tin đối chiếu/).fill('Kiểm thử trên trình duyệt');
    await hold.getByRole('checkbox').check();
    await hold.getByRole('button', { name: 'Xác nhận đã nhận tiền' }).click();
    await expect(hold.getByText('Đang giữ', { exact: true })).toBeVisible();
    await unfold(page, 'Gia hạn');
    await hold.getByLabel(/^Số ngày thêm/).fill('2');
    await hold
      .getByLabel(/^Lý do/)
      .first()
      .fill('Khách đi công tác');
    await hold.getByRole('button', { name: 'Gia hạn' }).click();
    await expect(hold.getByText('2 ngày')).toBeVisible();
  });

  test('makes a voucher that customers then see', async ({ page }, { project }) => {
    const code = `E2E${project.name.toUpperCase()}${Date.now() % 1_000_000}`;
    await open(page, '/admin/coupons');
    await page
      .getByRole('button', { name: /Thêm mã|Tạo mã/ })
      .first()
      .click();
    const form = page.getByRole('dialog');
    await form.getByLabel('Mã', { exact: false }).first().fill(code);
    await form.getByLabel(/^Tiêu đề/).fill(`Mã nghiệm thu ${code}`);
    await form.getByLabel(/^Giảm giá/).fill('5');
    // Shown to everybody, but out of reach of the orders that other flows place meanwhile.
    await form.getByLabel(/^Tiền hàng tối thiểu/).fill('900000000');
    await form.getByRole('checkbox', { name: 'Hiện trong ví voucher của khách' }).check();
    await form.locator('button[type=submit]').click();
    await expect(form).toBeHidden();
    await expect(page.getByRole('button', { name: `Sửa mã ${code}` })).toBeVisible();

    await open(page, `${STORE_URL}/vi/uu-dai`);
    await expect(page.getByRole('main').getByText(`Mã nghiệm thu ${code}`).first()).toBeVisible();
  });
});

test.describe('staff', () => {
  test.use({ baseURL: ADMIN_URL });
  test.beforeEach(({ context }) => continueAs(context, 'staff'));

  test('see the work of the day but not the money', async ({ page }) => {
    for (const path of ['orders', 'products', 'returns', 'reservations', 'contacts', 'shipping/print'])
      await open(page, `/admin/${path}`);
    for (const path of ['finance', 'analytics', 'coupons', 'commerce/policies', 'customers', 'audit']) {
      await page.goto(`/admin/${path}`);
      await expect(page, path).toHaveURL(/\/admin\/orders$/);
    }
  });
});
