import { randomUUID } from 'node:crypto';
import { type Page } from '@playwright/test';
import { type ShopUnderTest } from '../../src/recording/shop-under-test.ts';
import { expect, open, test } from '../test.ts';
import { continueAs, resume } from './admin-session.ts';
import { customerOf, HOLD_RULE_VERSION, madeUpShop, MODELS, placePaidOrder, strictly } from './made-up-shop.ts';

const ADMIN_PAGES = [
  ...['dashboard', 'analytics', 'finance', 'finance/refunds', 'alerts', 'incidents', 'audit'],
  ...['products', 'products/create', 'products/report', 'products/conditions', 'categories', 'stock', 'suppliers'],
  ...['orders', 'orders/new', 'returns', 'reservations', 'shipping', 'shipping/print'],
  ...['customers', 'contacts', 'loyalty', 'coupons', 'recommendations'],
  ...['buyback', 'pawn', 'partners', 'partner-listings', 'commerce/policies'],
  ...['pricing', 'pricing/approvals', 'pricing/reconciliation', 'sales', 'marketing'],
];

/** What customers did before somebody opens the admin site. */
const shopWithCustomer = async (width: string): Promise<ShopUnderTest> => {
  await resume('admin');
  const shop = madeUpShop();
  await shop.signIn('admin', customerOf(width));
  return shop;
};

const unfold = (page: Page, title: string): Promise<void> => page.locator('summary', { hasText: title }).click();

test.describe('a guest', () => {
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
  test.beforeEach(({ context }) => continueAs(context, 'finance'));

  test('opens every page of the menu', async ({ page }) => {
    test.setTimeout(120_000);
    for (const path of ADMIN_PAGES) await open(page, `/admin/${path}`);
  });

  test('accepts a paid order and books its courier', async ({ page }, { project }) => {
    const shop = await shopWithCustomer(project.name);
    const orderId = await placePaidOrder(shop, customerOf(project.name), 'bought');
    // Until then nobody knows how the order is packed.
    await shop.eventsHandled();
    await open(page, `/admin/orders?q=MU${orderId}`);
    await page.getByRole('link', { name: `MU${orderId}` }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/orders/${orderId}$`));
    const order = page.getByRole('main');
    await expect(order).toContainText(MODELS.bought.priceVnd.toLocaleString('vi-VN'));
    await order.getByRole('button', { name: /^Tạo vận đơn cho/ }).click();
    await expect(order.getByText('Chờ lấy hàng').first()).toBeVisible();
    await expect(order).toContainText('SIM');
  });

  test('writes down the deposit of a hold and gives it more days', async ({ page }, { project }) => {
    const shop = await shopWithCustomer(project.name);
    const [send, customer] = [strictly(shop), customerOf(project.name)];
    const wanted = { productId: await shop.productId(MODELS.held.sku), quantity: 1 };
    const quote = await send(customer, 'POST', '/api/reservations/quote', wanted);
    const hold = await send(customer, 'POST', '/api/reservations', {
      ...{ ...wanted, termsAccepted: true, termsVersion: HOLD_RULE_VERSION },
      ...{ expectedTotal: quote.number('total'), requestKey: randomUUID() },
    });
    const holdId = hold.number('id');
    await open(page, '/admin/reservations');
    await page.getByRole('link', { name: `H${holdId}`, exact: true }).click();
    const contract = page.getByRole('main');
    await expect(contract.getByText('Chờ xác nhận tiền')).toBeVisible();
    await unfold(page, 'Ghi nhận tiền khách chuyển');
    await contract.getByLabel(/^Mã giao dịch ngân hàng/).fill(`FT-E2E-${project.name}-${Date.now()}`);
    await contract.getByLabel(/^Chứng từ ngân hàng/).fill('Sao kê thử, dòng 8');
    await contract.getByLabel(/^Thông tin đối chiếu/).fill('Kiểm thử trên trình duyệt');
    await contract.getByRole('checkbox').check();
    await contract.getByRole('button', { name: 'Xác nhận đã nhận tiền' }).click();
    await expect(contract.getByText('Đang giữ', { exact: true })).toBeVisible();
    await unfold(page, 'Gia hạn');
    await contract.getByLabel(/^Số ngày thêm/).fill('2');
    await contract
      .getByLabel(/^Lý do/)
      .first()
      .fill('Khách đi công tác');
    await contract.getByRole('button', { name: 'Gia hạn' }).click();
    await expect(contract.getByText('2 ngày')).toBeVisible();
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

    await open(page, '/vi/uu-dai');
    await expect(page.getByRole('main').getByText(`Mã nghiệm thu ${code}`).first()).toBeVisible();
  });
});

test.describe('staff', () => {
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
