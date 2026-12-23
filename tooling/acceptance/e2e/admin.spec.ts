import { runScenario } from '../src/recording/run-scenario.ts';
import { buy, SKU } from '../src/scenarios/fixtures.ts';
import { ADMIN_URL, OUTSIDE_URL, SERVER, STORE_URL } from './targets.ts';
import { expect, open, signIn, test } from './test.ts';

const ADMIN_PAGES = [
  'dashboard',
  'analytics',
  'finance',
  'products',
  'products/report',
  'products/conditions',
  'products/new',
  'categories',
  'stock',
  'coupons',
  'orders',
  'orders/new',
  'returns',
  'customers',
  'contacts',
  'loyalty',
  'reservations',
  'buyback',
  'pawn',
  'partners',
  'partner-listings',
  'suppliers',
  'commerce/policies',
  'pricing',
  'pricing/approvals',
  'pricing/reconciliation',
  'sales',
  'alerts',
  'shipping',
  'marketing',
  'recommendations',
];

test.describe('admin', () => {
  test.use({ baseURL: ADMIN_URL });

  test('sends a guest to sign in and back to the page asked for', async ({ page }) => {
    await page.goto('/vi/admin/orders');
    await expect(page).toHaveURL(/\/vi\/auth\/signin\?redirect=%2Fvi%2Fadmin%2Forders/);
  });

  test('every page opens for an admin', async ({ page }) => {
    test.setTimeout(120_000);
    await signIn(page.request, 'admin');
    for (const path of ADMIN_PAGES) await open(page, `/vi/admin/${path}`);
  });

  test('an admin finds a paid order and confirms it', async ({ page }, { project }) => {
    let orderId = 0;
    const { stoppedBy } = await runScenario(
      {
        name: 'a paid order',
        visitors: ['admin', 'finance'],
        run: async (shop) => {
          const key = `acceptance-e2e-${project.name}-${Date.now()}`;
          orderId = await buy(shop, 'finance', { sku: SKU.full, key, plan: 'full' });
        },
      },
      { baseUrl: STORE_URL, outsideUrl: OUTSIDE_URL, server: SERVER, startedAt: new Date() },
    );
    expect(stoppedBy).toBeUndefined();

    await signIn(page.request, 'admin');
    await open(page, '/vi/admin/orders');
    await page.getByRole('searchbox', { name: 'Tìm đơn hàng' }).fill(`MU${orderId}`);
    await page.getByRole('button', { name: `Mở bản ghi ${orderId}` }).click();
    await expect(page).toHaveURL(new RegExp(`/vi/admin/orders/${orderId}$`));
    const order = page.getByRole('main');
    await expect(order).toContainText('1.582.000 ₫');
    await order.getByRole('button', { name: 'Xác nhận đơn', exact: true }).click();
    await expect(order.getByText('Chờ xác nhận')).toBeHidden();
    await expect(order).toContainText('SIM');
  });

  test('an admin creates a voucher that customers then see', async ({ page }, { project }) => {
    const code = `E2E${project.name.toUpperCase()}${Date.now() % 1_000_000}`;
    await signIn(page.request, 'admin');
    await open(page, '/vi/admin/coupons');
    await page.getByRole('button', { name: '+ Thêm khuyến mãi' }).click();
    const form = page.getByRole('dialog', { name: 'Thêm khuyến mãi' });
    await form.getByRole('textbox', { name: 'Mã', exact: true }).fill(code);
    await form.getByRole('textbox', { name: 'Tiêu đề' }).fill(`Mã nghiệm thu ${code}`);
    await form.getByRole('textbox', { name: 'Giảm giá (%)' }).fill('5');
    // Shown to everyone, but out of reach of the orders that other tests place meanwhile.
    await form.getByRole('textbox', { name: /^Tiền hàng hợp lệ tối thiểu/ }).fill('900000000');
    await form.getByRole('checkbox', { name: 'Hiện trong ví voucher của khách' }).check();
    await form.getByRole('button', { name: 'Lưu' }).click();
    await expect(form).toBeHidden();
    await page.getByRole('textbox', { name: 'Tìm theo mã hoặc tiêu đề' }).fill(code);
    await expect(page.getByRole('row', { name: new RegExp(code) })).toContainText('5%');

    await open(page, `${STORE_URL}/vi/uu-dai`);
    await expect(page.getByRole('main').getByText(`Mã nghiệm thu ${code}`).first()).toBeVisible();
  });

  test('staff see the work of the day but not the money', async ({ page }) => {
    await signIn(page.request, 'staff');
    await open(page, '/vi/admin/orders');
    for (const path of ['finance', 'analytics', 'coupons', 'commerce/policies']) {
      await page.goto(`/vi/admin/${path}`);
      await expect(page, path).toHaveURL(/\/vi\/admin\/(orders|dashboard)$/);
    }
  });
});
