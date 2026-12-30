import { type Locator, type Page } from '@playwright/test';
import { expect, open } from '../test.ts';
import { test } from './desk.ts';
import { fillAddress, orderCard, placeOrder, signUp } from './shopping.ts';

const PRICE_VND = 450_000;
const SALE_VND = 400_000;
const inVnd = (amountVnd: number): string => amountVnd.toLocaleString('vi-VN');

const choose = async (place: Locator, field: string, option: string): Promise<void> => {
  await place.getByRole('combobox', { name: new RegExp(`^${field}`) }).click();
  await place.page().getByRole('option', { name: option, exact: true }).click();
};

/** Adds the part with its model, photo, price and first units, and gives its SKU. */
const addPart = async (desk: Page, name: string, model: Readonly<{ code: string; name: string }>): Promise<string> => {
  await open(desk, '/admin/parts/new');
  const form = desk.getByRole('main');
  await form.getByLabel(/^Tên đồ lẻ/).fill(name);
  await choose(form, 'Danh mục chính', 'Vũ khí mô hình › Kiếm');

  const photo = await desk.request.get('/icons/icon-512.png');
  const file = { name: 'kiem.png', mimeType: 'image/png', buffer: await photo.body() };
  await form.getByLabel('Chọn ảnh chính').setInputFiles(file);

  await form.getByRole('button', { name: 'Thêm mô hình mới' }).click();
  const newModel = desk.getByRole('dialog', { name: 'Thêm mô hình tương thích' });
  await newModel.getByLabel(/^Mã mô hình/).fill(model.code);
  await newModel.getByLabel(/^Tên mô hình/).fill(model.name);
  await newModel.getByLabel(/^Thương hiệu/).fill('Hãng thử');
  await newModel.getByLabel(/^Tên gọi khác/).fill(`Biệt danh ${model.code}`);
  await newModel.getByRole('button', { name: 'Lưu mô hình' }).click();
  await expect(newModel).toBeHidden();
  await expect(form.getByRole('button', { name: `Bỏ ${model.name}` })).toBeVisible();

  await choose(form, 'Tình trạng', 'Mới tháo bộ');
  await form.getByLabel(/^Số lượng đang có/).fill('5');
  await form.getByLabel(/^Giá vốn một món/).fill('100000');
  await form.getByLabel(/^Giá bán/).fill(String(PRICE_VND));
  await choose(form, 'Trạng thái', 'Đang bán');
  await form.getByRole('button', { name: 'Tạo và đăng bán' }).click();
  await expect(desk).toHaveURL(/\/admin\/parts\/\d+$/);
  // The page of the part takes the place of the form a moment later.
  await expect(form.getByLabel('SKU')).toHaveValue(/^UM-DL-VK-\d{4}$/);
  return form.getByLabel('SKU').inputValue();
};

test('a loose part goes from the desk to the shelf, into an order and back', async ({ page, desk }, { project }) => {
  test.setTimeout(180_000);
  const { name: width } = project;
  const name = `Kiếm thử ${width}`;
  const model = { code: `KIEM-${width.toUpperCase()}`, name: `Mẫu kiếm ${width}` };
  const sku = await addPart(desk, name, model);

  await signUp(page, `do-le-${width}@test.example`);
  // Found by another name of the model, then narrowed and cleared.
  await open(page, '/vi/do-le');
  const search = page.getByRole('search').getByRole('searchbox');
  await search.fill(`biet danh ${model.code.toLowerCase()}`);
  await expect(page.getByRole('group', { name: 'Gợi ý' }).getByRole('link', { name })).toBeVisible();
  await search.press('Enter');
  await expect(page).toHaveURL(/[?&]q=biet/);
  const shelf = page.getByRole('main');
  await expect(shelf.getByRole('article')).toHaveCount(1);
  await page.getByRole('button', { name: 'Xóa bộ lọc' }).first().click();
  await expect(page).toHaveURL(/\/vi\/do-le$/);
  await open(page, `/vi/do-le?category=vu-khi-mo-hinh&model=${model.code}&inStock=true`);
  await shelf.getByRole('link', { name, exact: true }).last().click();

  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
  await expect(shelf).toContainText(sku);
  await expect(shelf).toContainText(inVnd(PRICE_VND));
  await expect(shelf).toContainText('Còn 5 món');
  await expect(shelf).toContainText('Đã xác nhận lắp vừa');
  await page.getByRole('button', { name: 'Xem ảnh lớn' }).click();
  await page.getByRole('dialog', { name: 'Xem ảnh lớn' }).press('Escape');

  await page.getByRole('button', { name: 'Tăng số lượng' }).click();
  await shelf.getByRole('button', { name: 'Thêm vào giỏ hàng' }).click();
  await open(page, '/vi/cart');
  await expect(shelf.getByRole('status', { name: `Số lượng ${name}` })).toHaveText('2');
  await fillAddress(shelf);
  const orderId = await placeOrder(page);

  // Two units are in the order; the desk counts them apart, and takes one more out by hand.
  await desk.reload();
  const sheet = desk.getByRole('main');
  await expect(sheet.getByRole('tab', { name: 'Tồn kho (3)' })).toBeVisible();
  await expect(sheet.getByRole('region', { name: /nhập xuất đồ lẻ/ })).toContainText(`Đơn #${orderId}`);
  await sheet.getByRole('button', { name: 'Xuất kho' }).click();
  const issue = desk.getByRole('dialog', { name: 'Xuất kho không qua đơn' });
  await issue.getByLabel(/^Số lượng xuất/).fill('1');
  await choose(issue, 'Lý do', 'Hàng hỏng, lỗi');
  await issue.getByRole('button', { name: 'Xuất kho' }).click();
  await expect(sheet.getByRole('tab', { name: 'Tồn kho (2)' })).toBeVisible();

  await open(page, '/vi/order-history');
  const order = orderCard(page, orderId);
  await order.getByRole('button', { name: 'Huỷ đơn hàng' }).click();
  const question = page.getByRole('dialog', { name: new RegExp(`MU${orderId}\\b`) });
  await question.getByRole('radio', { name: 'Đặt trùng đơn' }).check();
  await question.getByRole('button', { name: 'Xác nhận huỷ' }).click();
  await expect(order.getByText('Đã huỷ', { exact: true })).toBeVisible();
  await desk.reload();
  await expect(sheet.getByRole('tab', { name: 'Tồn kho (4)' })).toBeVisible();

  // The line of the order still leads to the part.
  await order.getByRole('button', { name: 'Xem chi tiết' }).click();
  await order.getByRole('link', { name }).first().click();
  await expect(page).toHaveURL(/\/vi\/do-le\/kiem-thu-/);
});

test('a hidden part is off the shelf at once, and a sale shows both prices', async ({ page, desk }, { project }) => {
  test.setTimeout(120_000);
  const { name: width } = project;
  const name = `Khiên thử ${width}`;
  await addPart(desk, name, { code: `KHIEN-${width.toUpperCase()}`, name: `Mẫu khiên ${width}` });
  const sheet = desk.getByRole('main');
  await sheet.getByLabel(/^Giá khuyến mãi/).fill(String(SALE_VND));
  await sheet.getByLabel(/^Bắt đầu khuyến mãi/).fill('01/01/2026 00:00');
  await sheet.getByLabel(/^Kết thúc khuyến mãi/).fill('01/01/2099 00:00');
  await sheet.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(sheet.getByText('Mọi thay đổi đã được lưu.')).toBeVisible();

  const address = `/vi/do-le?q=${encodeURIComponent(name)}`;
  await open(page, `${address}&onSale=true`);
  const card = page.getByRole('main').getByRole('article').filter({ hasText: name });
  await expect(card).toContainText(inVnd(SALE_VND));
  await expect(card).toContainText(inVnd(PRICE_VND));

  await choose(sheet, 'Trạng thái', 'Đang ẩn');
  await sheet.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(sheet.getByText('Mọi thay đổi đã được lưu.')).toBeVisible();
  await open(page, address);
  await expect(page.getByRole('main')).toContainText('Chưa có đồ lẻ phù hợp.');
});
