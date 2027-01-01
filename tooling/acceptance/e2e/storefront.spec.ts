import { ACCOUNTS } from '../src/shop/environment.ts';
import { expect, open, payQr, signIn, test } from './test.ts';

const MODEL = { name: 'MNP-XH04 - Ne Zha / Na Tra (màu gốc)', path: '/vi/san-pham/mnp-xh04-ne-zha-na-tra-mau-goc' };
const PUBLIC_PAGES = [
  '/vi',
  '/en',
  '/vi/cua-hang',
  '/vi/uu-dai',
  '/vi/huong-dan',
  '/vi/services',
  '/vi/services/loyalty',
  '/vi/services/sell',
  '/vi/services/trade',
  '/vi/services/pawn',
  '/vi/services/partner',
  '/vi/reservations',
  '/vi/about',
  '/vi/contact',
  '/vi/cart',
  '/vi/auth/signin',
  '/vi/auth/signup',
  '/vi/auth/forgot-password',
];
const ACCOUNT_PAGES = [
  '/vi/user-profile',
  '/vi/order-history',
  '/vi/account/addresses',
  '/vi/account/notifications',
  '/vi/wishlist',
];

test.describe('storefront', () => {
  test('every public page opens', async ({ page }) => {
    for (const path of PUBLIC_PAGES) await open(page, path);
  });

  test('the pages of an account open for its customer and send a guest to sign in', async ({ page }) => {
    for (const path of ACCOUNT_PAGES) {
      await page.goto(path);
      await expect(page).toHaveURL(new RegExp(`/vi/auth/signin\\?redirect=${encodeURIComponent(path)}`));
    }
    await signIn(page.request, 'customer');
    for (const path of ACCOUNT_PAGES) await open(page, path);
  });

  test('a customer finds a model by name and opens it', async ({ page }) => {
    await open(page, '/vi/cua-hang');
    const search = page.getByRole('search');
    await search.getByRole('searchbox').fill('MNP-XH04 - Ne Zha');
    await search.getByRole('button').click();
    await expect(page).toHaveURL(/[?&]q=MNP-XH04/);
    await page.getByRole('main').getByRole('link', { name: MODEL.name, exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`${MODEL.path}$`));
    await expect(page.getByRole('heading', { level: 1, name: MODEL.name })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Giá và ưu đãi' })).toContainText('666.667 ₫');
  });

  test('an unknown search says so and offers nothing', async ({ page }) => {
    await open(page, '/vi/cua-hang?q=khong-co-mo-hinh-nay');
    await expect(page.getByRole('main').getByRole('status').first()).toContainText('0 mô hình');
  });

  test('sorting by price puts the cheapest model first', async ({ page }) => {
    await open(page, '/vi/cua-hang');
    await page.getByRole('combobox', { name: 'Sắp xếp' }).selectOption({ label: 'Giá tăng dần' });
    await expect(page).toHaveURL(/sort/);
    const cheapest = await page.request.get('/api/products?sort=price_asc&per_page=1');
    const { payload } = (await cheapest.json()) as { payload: { data: { name: string }[] } };
    await expect(
      page
        .getByRole('main')
        .getByRole('link', { name: payload.data[0]?.name ?? '' })
        .first(),
    ).toBeVisible();
  });

  test('the language switch keeps the visitor on the same page', async ({ page }) => {
    await open(page, MODEL.path);
    await page.getByRole('link', { name: 'Switch to English' }).first().click();
    await expect(page).toHaveURL(/\/en\/san-pham\/mnp-xh04/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('sign in refuses a wrong password and returns to the page asked for', async ({ page }) => {
    await page.goto('/vi/auth/signin?redirect=%2Fvi%2Fuser-profile');
    const form = page.getByRole('main');
    await form.getByRole('textbox', { name: 'Email' }).fill(ACCOUNTS.finance.email.replace('19', '18'));
    await form.getByRole('textbox', { name: 'Mật khẩu' }).fill('sai-mat-khau');
    await form.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page.getByText('Email hoặc mật khẩu không chính xác.').first()).toBeVisible();
    await form.getByRole('textbox', { name: 'Mật khẩu' }).fill(ACCOUNTS.finance.password);
    await form.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page).toHaveURL(/\/vi\/user-profile$/);
  });

  test('a customer pays a deposit by QR and gets an order', async ({ page }, { project }) => {
    // Each width buys as a customer of its own: an account can have one open payment at a time.
    await signIn(page.request, project.name === 'phone' ? 'customer' : 'stranger');
    await open(page, MODEL.path);
    await page
      .getByRole('group', { name: 'Thao tác mua hàng' })
      .getByRole('button', { name: 'Thêm vào giỏ hàng' })
      .click();
    await expect(page.getByRole('link', { name: 'Giỏ hàng · 1 sản phẩm' }).first()).toBeVisible();

    await open(page, '/vi/cart');
    const cart = page.getByRole('main');
    await cart.getByRole('combobox', { name: 'Tỉnh/Thành phố' }).click();
    await cart.getByRole('button', { name: 'Thành phố Hồ Chí Minh' }).click();
    await cart.getByRole('combobox', { name: 'Phường/Xã' }).click();
    await cart.getByRole('button', { name: 'Phường Sài Gòn' }).click();
    await cart.getByRole('textbox', { name: 'Số nhà, tên đường' }).fill('12 Lê Lợi');
    await expect(cart.getByText('Phí vận chuyển ước tính: 82.000 ₫.')).toBeVisible();
    // On a phone the bar with the button makes room for the keyboard while someone types.
    await cart.getByRole('textbox', { name: 'Số nhà, tên đường' }).blur();
    await page.getByRole('button', { name: 'Thanh toán', exact: true }).click();

    const review = page.getByRole('dialog', { name: 'Xác nhận đặt hàng' });
    await expect(review).toContainText('748.667 ₫');
    await expect(review).toContainText('666.667 ₫');
    await review.getByRole('button', { name: 'Thanh toán bằng mã QR' }).click();

    const qr = page.getByRole('dialog', { name: 'Quét mã QR để thanh toán' });
    await expect(qr).toContainText('82.000 ₫');
    const memo = /MUC\d+/.exec(await qr.innerText())?.[0] ?? '';
    await payQr(page.request, memo);

    await expect(page).toHaveURL(/\/vi\/thank-you\?orderId=\d+$/, { timeout: 30_000 });
    const orderId = new URL(page.url()).searchParams.get('orderId') ?? '';
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Cảm ơn');
    await expect(page.getByRole('main')).toContainText(`MU${orderId}`);
    await open(page, '/vi/order-history');
    await expect(page.getByRole('article', { name: `Đơn MU${orderId}` })).toContainText('Đã thanh toán 82.000 ₫');
  });

  test('a customer cannot open the admin', async ({ page }) => {
    await signIn(page.request, 'customer');
    await page.goto('/vi/admin/orders');
    await expect(page).toHaveURL(/\/vi$/);
  });
});
