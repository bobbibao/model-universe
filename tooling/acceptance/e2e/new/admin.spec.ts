import { randomUUID } from 'node:crypto';
import { type Page } from '@playwright/test';
import { type ShopUnderTest } from '../../src/recording/shop-under-test.ts';
import { expect, expectToFit, open, test } from '../test.ts';
import { ADMIN_PAGES, continueAs, resume } from './admin-session.ts';
import { expectAccess } from './expect-access.ts';
import { customerOf, HOLD_RULE_VERSION, madeUpShop, MODELS, placePaidOrder, strictly } from './made-up-shop.ts';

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

  test('opens every page of the menu, but not the capital of the owner', async ({ page }) => {
    test.setTimeout(120_000);
    for (const path of ADMIN_PAGES) await open(page, `/admin/${path}`);
    await page.goto('/admin/finance/capital');
    await expect(page).toHaveURL(/\/admin\/dashboard$/);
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
    await form.getByRole('checkbox', { name: 'Hiện trong ví mã ưu đãi của khách' }).check();
    await form.locator('button[type=submit]').click();
    await expect(form).toBeHidden();
    await expect(page.getByRole('button', { name: `Sửa mã ${code}` })).toBeVisible();

    await open(page, '/vi/uu-dai');
    await expect(page.getByRole('main').getByText(`Mã nghiệm thu ${code}`).first()).toBeVisible();
  });
});

/** The Monday of a finished week, counted back from today in Vietnam. */
const mondayBefore = (weeks: number): string => {
  const today = new Date(Date.now() + 7 * 3_600_000);
  const sinceMonday = (today.getUTCDay() + 6) % 7;
  return new Date(today.getTime() - (sinceMonday + weeks * 7) * 86_400_000).toISOString().slice(0, 'YYYY-MM-DD'.length);
};

test.describe('the owner', () => {
  test.beforeEach(({ context }) => continueAs(context, 'admin'));

  test('puts capital in, closes a week, divides its profit and takes their part', async ({ page }, { project }) => {
    test.setTimeout(120_000);
    // A week is divided once, so each width has its own.
    const monday = mondayBefore(project.name === 'phone' ? 2 : 3);
    const period = `from=${monday}&to=${monday}`;
    const main = page.getByRole('main');
    await open(page, `/admin/finance/capital?tab=book`);
    await main.getByRole('button', { name: 'Nhập vốn' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel(/^Số tiền/).fill('20000000');
    await dialog.getByLabel(/^Nội dung hoặc chứng từ/).fill(`Góp thử ${project.name}`);
    await dialog.getByRole('button', { name: 'Xác nhận vào sổ' }).click();
    await expect(dialog).toBeHidden();
    await expect(main.getByText(`Góp thử ${project.name}`)).toBeVisible();

    await open(page, `/admin/finance/capital?tab=weeks&${period}`);
    await main.getByRole('link', { name: /^Mở tuần/ }).click();
    await expect(page).toHaveURL(new RegExp(`/weeks/${monday}$`));
    await expect(main.getByText('Chưa chốt')).toBeVisible();
    // Nothing was sold that week, so the owner types what they know.
    await main.getByRole('combobox', { name: /^Lấy lợi nhuận từ/ }).click();
    await page.getByRole('option', { name: 'Số tôi đã kiểm tra' }).click();
    await main.getByLabel(/^Lợi nhuận hoặc khoản lỗ/).fill('10000000');
    await main.getByLabel(/^Căn cứ/).fill('Sổ tay của chủ');
    await main.getByRole('button', { name: 'Chốt lợi nhuận tuần' }).click();

    await main.getByLabel(/^Giữ lại kinh doanh/).fill('70');
    await expect(main.getByText('3.000.000')).toBeVisible();
    await main.getByLabel(/^Ghi chú/).fill('Chia 70/30');
    await main.getByRole('button', { name: 'Chia lợi nhuận', exact: true }).click();
    await main.getByLabel(/^Tiền cửa hàng đang có/).fill('5000000');
    await main.getByLabel(/^Nội dung/).fill('Rút phần của tuần');
    await main.getByRole('button', { name: 'Ghi đã rút lợi nhuận' }).click();
    await expect(main.getByText('Phần của chủ ở tuần này đã trả hết.')).toBeVisible();
    await expectToFit(page, 'a week that is divided');
    await expectAccess(page, 'a week that is divided');

    await open(page, `/admin/finance/capital?${period}`);
    const profit = main.getByRole('region', { name: 'Lợi nhuận đã chốt' });
    await expect(profit).toContainText('10.000.000');
    await expect(profit).toContainText('7.000.000');
    await expectAccess(page, 'the overview of the capital');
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
