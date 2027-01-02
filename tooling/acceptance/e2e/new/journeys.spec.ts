import { type Page } from '@playwright/test';
import { expect, open } from '../test.ts';
import { test } from './desk.ts';
import { deliver, photo, video } from '../../src/scenarios/fixtures.ts';
import { type Account, type ShopUnderTest } from '../../src/recording/shop-under-test.ts';
import { resume } from './admin-session.ts';
import { addModel, customerOf, madeUpShop, MODELS, placePaidOrder, strictly } from './made-up-shop.ts';
import { fillAddress, orderCard, pathOf, placeOrder, putInBag, signIn, signUp } from './shopping.ts';

const filesOf = (...files: readonly File[]) =>
  Promise.all(
    files.map(async (file) => ({
      ...{ name: file.name, mimeType: file.type },
      buffer: Buffer.from(await file.arrayBuffer()),
    })),
  );

/** What happened before a flow starts goes straight to the api. */
const shopWith = async (customer: Account): Promise<ShopUnderTest> => {
  await resume('admin');
  const shop = madeUpShop();
  await shop.signIn('admin', customer);
  return shop;
};

/** Opens a folded part of a page, unless it is open already. */
const unfold = async (desk: Page, title: string): Promise<void> => {
  const part = desk
    .getByRole('main')
    .locator('details')
    .filter({ has: desk.locator('summary', { hasText: title }) });
  if ((await part.getAttribute('open')) === null) await part.locator('summary').first().click();
};

const choose = async (desk: Page, field: string, option: string): Promise<void> => {
  await desk
    .getByRole('main')
    .getByRole('combobox', { name: new RegExp(`^${field}`) })
    .click();
  await desk.getByRole('option', { name: option, exact: true }).click();
};

/** Money that somebody at the shop saw on the bank statement. */
const recordTransfer = async (desk: Page, reference: string, submit: string): Promise<void> => {
  const main = desk.getByRole('main');
  await main.getByLabel(/^Mã giao dịch ngân hàng/).fill(reference);
  await main.getByLabel(/^Thông tin đối chiếu/).fill('Sao kê thử, dòng 8');
  await main.getByRole('checkbox', { name: /^Tôi đã kiểm tra/ }).check();
  await main.getByRole('button', { name: submit }).click();
};

const openOrder = async (desk: Page, orderId: number): Promise<void> => {
  await open(desk, `/admin/orders?q=MU${orderId}`);
  await desk
    .getByRole('main')
    .getByRole('link', { name: `MU${orderId}` })
    .click();
  await expect(desk).toHaveURL(new RegExp(`/admin/orders/${orderId}$`));
};

const moveParcel = async (desk: Page, status: string): Promise<void> => {
  const main = desk.getByRole('main');
  await unfold(desk, 'Sửa trạng thái vận đơn');
  await choose(desk, 'Trạng thái mới', status);
  await main.getByRole('button', { name: 'Lưu trạng thái' }).click();
  // The parcel is drawn anew, with the form folded away.
  await expect(main.getByRole('combobox', { name: /^Trạng thái mới/ })).toBeHidden();
  // Its journey, folded away below, says the same words.
  await expect(main.getByRole('listitem').filter({ hasText: 'mô phỏng' }).locator('[data-status]')).toHaveText(status);
};

test('a visitor signs up, buys and pays; the shop sends it; the customer reviews it and gets points', async ({
  page,
  desk,
}, { project }) => {
  test.setTimeout(180_000);
  await signUp(page, `mua-${project.name}-${Date.now()}@test.example`);
  await putInBag(page, pathOf('bought'));
  await open(page, '/vi/cart');
  await fillAddress(page.getByRole('main'));
  const orderId = await placeOrder(page);
  await expect(page.getByRole('main')).toContainText('000000000000');

  await openOrder(desk, orderId);
  const order = desk.getByRole('main');
  await unfold(desk, 'Ghi nhận khoản trả trước');
  await recordTransfer(desk, `FT-E2E-MU${orderId}`, 'Xác nhận đã nhận chuyển khoản');
  await order.getByRole('button', { name: 'Xác nhận đơn' }).click();
  await expect(order.getByText(/^Đã xác nhận lúc/)).toBeVisible();

  // Packed: the label is printed at the desk for the labels.
  await expect(async () => {
    await open(desk, '/admin/shipping/print');
    await expect(desk.getByRole('checkbox', { name: `Chọn MU${orderId} kiện 1` })).toBeVisible({ timeout: 1000 });
  }).toPass();
  const labels = desk.getByRole('main');
  await desk.getByRole('checkbox', { name: 'Chọn tất cả nhãn' }).uncheck();
  await desk.getByRole('checkbox', { name: `Chọn MU${orderId} kiện 1` }).check();
  const pdf = desk.context().waitForEvent('page');
  await labels.getByRole('button', { name: 'In 1 nhãn' }).click();
  await (await pdf).close();
  await expect(desk.getByText(/^Đã tạo đợt in #\d+ với 1 nhãn\.$/).first()).toBeVisible();
  await openOrder(desk, orderId);
  await moveParcel(desk, 'Đã lấy hàng');
  await moveParcel(desk, 'Đang vận chuyển');
  await moveParcel(desk, 'Giao thành công');
  await expect(order.getByText('Đã giao', { exact: true }).first()).toBeVisible();

  // Nobody types what the goods cost: that is what their receipt says.
  await open(desk, `/admin/finance?tab=orders&q=${orderId}`);
  await order.getByRole('button', { name: `Đối soát MU${orderId}`, exact: true }).click();
  const costs = desk.getByRole('dialog');
  await expect(costs).toContainText(/Giá vốn theo lô nhập kho: 300\.000\s₫/);
  await costs.getByRole('checkbox', { name: /^Tôi đã kiểm tra giá vốn/ }).check();
  await costs.getByLabel(/^Căn cứ đối soát/).fill('Theo phiếu nhập');
  await costs.getByRole('button', { name: 'Lưu đối soát' }).click();
  await expect(costs).toBeHidden();
  await expect(order).toContainText('Đã rà soát');

  await open(page, '/vi/order-history');
  await orderCard(page, orderId)
    .getByRole('button', { name: /^Đánh giá/ })
    .click();
  const review = page.getByRole('dialog');
  const title = `Mô hình đẹp, đơn ${orderId}`;
  await review.getByRole('button', { name: '5 sao' }).click();
  await review.getByLabel('Tiêu đề đánh giá').fill(title);
  await review.getByRole('button', { name: 'Gửi đánh giá' }).click();
  await expect(page.getByText('Cảm ơn bạn đã đánh giá')).toBeVisible();
  await open(page, '/vi/user-profile?section=membership');
  const points = page.getByRole('main').getByRole('listitem').filter({ hasText: 'Thưởng đánh giá sản phẩm' });
  // Without a photo or video.
  await expect(points).toContainText(/\+5$/);
  await open(page, pathOf('bought'));
  await expect(page.getByRole('main')).toContainText(title);
});

test('a customer complains; the shop confirms it, takes the model back and pays the money back', async ({
  page,
  desk,
}, { project }) => {
  test.setTimeout(180_000);
  const shop = await shopWith(customerOf(project.name));
  const orderId = await placePaidOrder(shop, customerOf(project.name), 'returned');
  await deliver(shop, orderId, 'admin');
  await signIn(page, project.name);
  await open(page, '/vi/order-history');
  const order = orderCard(page, orderId);
  await order.getByRole('button', { name: 'Khiếu nại' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel(/^Số lượng/).selectOption('1');
  await form.getByLabel('Lý do').selectOption({ label: 'Hư hỏng khi vận chuyển' });
  await form.getByRole('button', { name: 'Gửi', exact: true }).click();
  await expect(form).toContainText('Vui lòng tải lên video mở hàng cho thấy lỗi.');
  await form.locator('input[type=file]').setInputFiles(await filesOf(video()));
  await expect(form).toContainText(video().name);
  await form.getByRole('button', { name: 'Gửi', exact: true }).click();
  await expect(form).toBeHidden();
  await expect(order.getByText('Khiếu nại: chờ shop kiểm tra')).toBeVisible();

  await open(desk, `/admin/returns?q=MU${orderId}`);
  await desk
    .getByRole('row')
    .filter({ hasText: `MU${orderId}` })
    .getByRole('link')
    .first()
    .click();
  await expect(desk).toHaveURL(/\/admin\/returns\/\d+$/);
  const work = desk.getByRole('main');
  await work.getByRole('button', { name: 'Xác nhận khiếu nại' }).click();
  await expect(work.getByRole('heading', { name: /^Khiếu nại KN\d+$/ })).toBeVisible();
  await choose(desk, 'Tình trạng thực nhận', 'Đã mở hộp, có thể bán');
  await work.getByRole('button', { name: 'Ghi nhận đã nhận hàng' }).click();
  await expect(work.getByText(/^Đã mở hộp, có thể bán/)).toBeVisible();
  await choose(desk, 'Phương án xử lý', 'Hoàn toàn bộ tiền hàng của đơn');
  await work.getByLabel(/^Nội dung gửi khách/).fill('Shop hoàn tiền mô hình bị hỏng khi vận chuyển');
  await work.getByRole('button', { name: 'Gửi phương án' }).click();

  await page.reload();
  await order.getByRole('button', { name: 'Xem chi tiết' }).click();
  await order.locator('.order-card-detail').getByRole('button', { name: 'Xem chi tiết' }).click();
  await expect(order).toContainText(/Khiếu nại KN\d+/);
  await expect(order).toContainText('Shop hoàn tiền mô hình');
  await order.getByRole('button', { name: 'Đồng ý đúng phương án này' }).click();
  await expect(order.getByText('Đã đồng ý, chờ thực hiện').first()).toBeVisible();

  await desk.reload();
  await work.getByLabel(/^Mã giao dịch ngân hàng/).fill(`FT-E2E-HOAN-${orderId}`);
  await work.getByLabel(/^Việc đã làm/).fill('Đã chuyển khoản lại cho khách');
  await work.getByRole('checkbox', { name: /^Tôi đã kiểm tra khách đã nhận đúng/ }).check();
  await work.getByRole('button', { name: 'Ghi nhận đã hoàn tất' }).click();
  await work.getByRole('button', { name: 'Nhập lại vào kho' }).click();
  await desk.getByRole('alertdialog').getByRole('button', { name: 'Nhập lại vào kho' }).click();
  await expect(work.getByText(/^Đã nhập lại kho/)).toBeVisible();
  await page.reload();
  await expect(order.getByText('Khiếu nại: đã xử lý xong')).toBeVisible();
});

test('a hold with a deposit becomes an order', async ({ page, desk }, { project }) => {
  test.setTimeout(180_000);
  await signIn(page, project.name);
  await open(page, pathOf('held'));
  await page
    .getByRole('main')
    .getByRole('button', { name: /^Đặt cọc giữ hàng/ })
    .click();
  const terms = page.getByRole('dialog');
  await expect(terms).toContainText(MODELS.held.name);
  await terms.getByRole('checkbox').check();
  await terms.getByRole('button', { name: 'Tạo yêu cầu giữ hàng' }).click();
  const hold = page.getByRole('main');
  await expect(hold).toContainText('000000000000');
  const holdId = new URL(page.url()).searchParams.get('hold') ?? '';

  await open(desk, `/admin/reservations?q=H${holdId}`);
  await desk.getByRole('link', { name: `H${holdId}`, exact: true }).click();
  const contract = desk.getByRole('main');
  await unfold(desk, 'Ghi nhận tiền khách chuyển');
  await contract.getByLabel(/^Chứng từ ngân hàng/).fill('Sao kê thử, dòng 9');
  await recordTransfer(desk, `FT-E2E-GH${holdId}`, 'Xác nhận đã nhận tiền');
  await expect(contract.getByText('Đang giữ', { exact: true })).toBeVisible();

  await page.reload();
  await expect(hold.getByRole('button', { name: 'Gửi yêu cầu nhận hàng' })).toBeVisible();
  await hold.getByLabel('Địa chỉ').fill('12 Lê Lợi');
  await hold.getByLabel(/^Tỉnh|^Thành/).fill('Thành phố Hồ Chí Minh');
  await hold.getByRole('button', { name: 'Gửi yêu cầu nhận hàng' }).click();
  await expect(page.getByText('Đã gửi yêu cầu nhận hàng.').first()).toBeVisible();
  await desk.reload();
  await contract.getByRole('button', { name: 'Xác nhận xuất hàng, tạo đơn' }).click();
  await expect(contract.getByText(/^Đã chuyển thành đơn/)).toBeVisible();
  await page.reload();
  await expect(hold.getByRole('link', { name: /^Xem đơn hàng/ })).toBeVisible();
});

test('a customer sells a model to the shop', async ({ page, desk }, { project }) => {
  await signIn(page, project.name);
  await open(page, '/vi/services/sell');
  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'Gửi yêu cầu Thu mua' }).click();
  await main.getByRole('combobox', { name: 'Chọn mô hình' }).fill('Sao Băng');
  await page.getByRole('option', { name: new RegExp(MODELS.bought.name) }).click();
  await main.getByRole('button', { name: 'Tiếp tục: thêm ảnh' }).click();
  const request = page.getByRole('region', { name: 'Thông tin mô hình gửi shop' });
  await request
    .locator('input[type=file]')
    .first()
    .setInputFiles(await filesOf(photo(1), photo(2), photo(3), video()));
  await request.getByRole('checkbox').check();
  await request.getByRole('button', { name: 'Gửi 1 mô hình' }).click();
  await expect(page.getByText(/^Đã gửi 1 yêu cầu/)).toBeVisible();

  const newest = main.getByRole('button', { name: /^TM\d+/ }).first();
  await expect(newest).toContainText('Đã gửi để kiểm tra');
  const code = /^TM\d+/.exec(await newest.innerText())?.[0] ?? '';
  const mine = main.getByRole('button', { name: new RegExp(`^${code}\\b`) });

  await open(desk, '/admin/buyback');
  await desk.getByRole('main').getByRole('link', { name: code, exact: true }).click();
  await expect(desk).toHaveURL(/\/admin\/buyback\/\d+$/);
  const work = desk.getByRole('main');
  await work.getByLabel(/^Giá thủ công/).fill('400000');
  await work.getByLabel(/^Chi tiết báo giá sơ bộ/).fill('Báo giá theo ảnh');
  await work.getByRole('button', { name: 'Gửi giá sơ bộ' }).click();
  await expect(desk.getByText('Đã gửi báo giá sơ bộ cho khách.').first()).toBeVisible();

  await page.reload();
  await mine.click();
  await expect(main).toContainText('400.000');
  await main.getByLabel(/^Mã vận đơn/).fill('giao trực tiếp');
  await main.getByRole('button', { name: 'Xác nhận đã gửi mô hình' }).click();
  await expect(main.getByText('Shop đang chờ nhận hàng').first()).toBeVisible();

  await desk.reload();
  await work.getByLabel(/^Ghi chú tình trạng kiện khi nhận/).fill('Kiện nguyên vẹn');
  await work.getByRole('checkbox', { name: /^Tôi xác nhận đã nhận đúng mô hình/ }).check();
  await work.getByRole('button', { name: 'Xác nhận đã nhận hàng' }).click();
  await work.getByLabel(/^Video mở kiện và ảnh kiểm hàng/).setInputFiles(await filesOf(video()));
  await expect(work.getByText('Đã có 1 tệp kiểm hàng')).toBeVisible();
  await work.getByRole('checkbox', { name: /^Hàng kiểm thực tế khớp/ }).check();
  await work.getByLabel(/^Giá chốt thủ công/).fill('350000');
  await work.getByLabel(/^Ghi chú kiểm hàng và lý do giá chốt/).fill('Giảm vì khiên xước');
  await work.getByRole('button', { name: /^Gửi giá chốt/ }).click();
  await expect(desk.getByText('Đã gửi giá chốt sau kiểm hàng.').first()).toBeVisible();

  await page.reload();
  await mine.click();
  await expect(main).toContainText('350.000');
  await main.getByRole('button', { name: 'Chấp nhận báo giá cuối này' }).click();
  await expect(main.getByText('Đã chấp nhận, chờ chi trả').first()).toBeVisible();

  await desk.reload();
  await expect(work.getByLabel(/^Số tiền cửa hàng chuyển khách/)).toHaveValue('350.000');
  await work.getByLabel(/^Mã giao dịch chuyển tiền cho khách/).fill(`FT-E2E-${code}`);
  await work.getByLabel(/^Ghi chú đối soát/).fill('Đã chuyển khoản cho khách');
  await work.getByRole('checkbox', { name: /^Tôi đã xác minh đúng số tiền này/ }).check();
  await work.getByRole('button', { name: 'Xác nhận đã thanh toán' }).click();
  await expect(desk.getByText('Đã ghi nhận tất toán.').first()).toBeVisible();

  await page.reload();
  await expect(
    main.getByRole('button', { name: new RegExp(`^${code} .*Đã trả tiền, chuyển quyền sở hữu`) }),
  ).toBeVisible();
});

/** The amount is that of the server: 5% of the goods. */
test('a new voucher takes its amount off at the checkout', async ({ page, desk }, { project }) => {
  await signIn(page, project.name);
  await putInBag(page, pathOf('bought'));
  await open(page, '/vi/cart');
  await open(desk, '/admin/coupons');
  await desk
    .getByRole('button', { name: /Thêm mã|Tạo mã/ })
    .first()
    .click();
  const code = `GIAM${project.name.toUpperCase()}${Date.now() % 1_000_000}`;
  const form = desk.getByRole('dialog');
  await form.getByRole('textbox', { name: 'Mã', exact: true }).fill(code);
  await form.getByLabel(/^Tiêu đề/).fill(`Mã thử ${code}`);
  await form.getByLabel(/^Giảm giá/).fill('5');
  await form.getByRole('checkbox', { name: 'Hiện trong ví mã ưu đãi của khách' }).check();
  await form.getByRole('button', { name: 'Lưu mã' }).click();
  await expect(form).toBeHidden();

  await page.reload();
  const bag = page.getByRole('main');
  await bag
    .getByRole('button', { name: /Voucher/ })
    .first()
    .click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: new RegExp(`^5%.*${code}`) })
    .click();
  await page.getByRole('dialog').getByRole('button', { name: 'Đồng ý' }).click();
  await expect(bag.getByRole('region', { name: 'Chọn voucher' })).toContainText('-30.000');
  await fillAddress(bag);
  const orderId = await placeOrder(page);
  await open(desk, `/admin/orders/${orderId}`);
  const order = desk.getByRole('main');
  await expect(order).toContainText(code);
  await expect(order).toContainText('-30.000 ₫');
});

test('goods that come in are for sale on the storefront', async ({ page, desk }, { project }) => {
  const shop = await shopWith(customerOf(project.name));
  const model = `Mẫu thử Nhập Kho ${project.name} ${Date.now() % 100_000}`;
  const send = strictly(shop);
  const categoryId = (await send('admin', 'GET', '/api/admin/categories')).number('0.id');
  const productId = await addModel(send, categoryId, { name: model, sku: `THU-NHAP-${Date.now()}`, priceVnd: 800_000 });
  const path = `/vi/shop/product/${productId}`;
  await open(page, path);
  await expect(page.getByRole('main').getByText('Tạm hết hàng', { exact: true })).toBeVisible();
  const supplier = `Nhà cung cấp thử ${Date.now()}`;
  await open(desk, '/admin/suppliers');
  await desk.getByRole('button', { name: 'Thêm nhà cung cấp' }).first().click();
  const form = desk.getByRole('dialog');
  await form.getByLabel(/^Tên nhà cung cấp/).fill(supplier);
  await form.getByRole('button', { name: 'Lưu nhà cung cấp' }).click();
  await expect(form).toBeHidden();
  await expect(desk.getByRole('main').getByText(supplier).first()).toBeVisible();

  await open(desk, '/admin/stock');
  const sheet = desk.getByRole('main');
  await sheet.getByLabel(/^Thêm sản phẩm/).fill(model);
  await sheet.getByRole('button', { name: new RegExp(model) }).click();
  await sheet.getByLabel('Số lượng').fill('3');
  await sheet.getByLabel('Giá nhập').fill('700000');
  await choose(desk, 'Nhà cung cấp', supplier);
  await sheet.getByRole('button', { name: 'Kiểm tra lại phiếu' }).click();
  await expect(sheet.getByRole('listitem').filter({ hasText: model })).toContainText(/Số lượng\s*3\D.*700\.000/);
  await sheet.getByRole('button', { name: 'Lưu phiếu nhập' }).click();
  await expect(sheet.getByText(/^Đã lưu phiếu nhập #\d+/)).toBeVisible();
  await expect(sheet.getByRole('row').filter({ hasText: supplier })).toContainText('2.100.000 ₫');

  await expect(async () => {
    await open(page, path);
    await expect(page.getByRole('main').getByRole('button', { name: 'Thêm vào giỏ hàng' })).toBeEnabled({
      timeout: 1000,
    });
  }).toPass();
  await expect(page.getByRole('main').getByText('Chỉ còn 3 sản phẩm')).toBeVisible();
});

test('a historical purchase earns only the verified amount after private proof is reviewed', async ({ page, desk }, {
  project,
}) => {
  await signIn(page, project.name);
  const product = `Sample model ${project.name}`;
  const address = '/vi/user-profile?section=membership';
  await open(page, address);
  const section = page.locator('details.membership-claim');
  await section.locator('summary').click();
  await section.getByLabel('Tên sản phẩm').fill(product);
  await section.locator('input[name="transactionDate"]').fill('2024-05-01');
  await section.getByLabel(/Tiền hàng đã trả/).fill('2000000');
  await expect(section).toContainText('Dự kiến 50 điểm');
  const submit = section.getByRole('button', { name: 'Gửi yêu cầu tích điểm' });
  await expect(submit).toBeDisabled();
  await section.locator('input[type=file]').setInputFiles(await filesOf(photo(1), video()));
  await expect(section).toContainText(video().name);
  await submit.click();
  await expect(section.getByRole('listitem')).toContainText(product);
  await open(desk, '/admin/loyalty');
  await desk.getByRole('link', { name: new RegExp(product) }).click();
  const panel = desk.getByRole('complementary', { name: 'Quyết định' });
  await panel.getByLabel(/^Giá trị đã xác minh/).fill('1800000');
  await panel.getByLabel(/^Mã giao dịch đã đối chiếu/).fill(`sample-invoice-${project.name}`);
  await panel.getByRole('checkbox', { name: /Tôi đã xác minh/ }).check();
  await panel.getByLabel(/^Lý do/).fill('Đã trừ phí giao hàng');
  await panel.getByRole('button', { name: 'Duyệt và cộng điểm' }).click();
  await expect(panel).toContainText('Điều chỉnh hoặc thu hồi');
  await open(page, address);
  await section.locator('summary').click();
  await expect(section.getByRole('listitem')).toContainText('45 điểm');
});
