import { expect, open, test } from '../test.ts';
import {
  answered,
  confirmAction,
  countMessages,
  lastAnswer,
  openAssistant,
  send,
  signIn,
  vndIn,
} from './conversation.ts';

const BUDGET_VND = 5_000_000;

test('a visitor finds a model with the assistant, sees the price of its page and puts it in the bag', async ({
  page,
}) => {
  await open(page, '/vi');
  await openAssistant(page);
  // A starter only fills the field: the visitor sends it.
  await page.getByRole('button', { name: /Tìm mô hình phù hợp/ }).click();
  await expect(page.getByLabel('Tin nhắn cho trợ lý')).toHaveValue(/Giúp tôi tìm mô hình/);

  const answer = await send(page, 'Tìm mô hình dưới 5 triệu còn hàng');
  const cards = answer.locator('.agent-product-card');
  await expect(cards.first()).toBeVisible();
  for (const card of await cards.all()) expect(vndIn(await card.innerText())).toBeLessThanOrEqual(BUDGET_VND);
  const card = cards.filter({ hasText: 'Đang có hàng' }).first();
  const name = await card.getByRole('link').locator('strong').innerText();
  const priceVnd = vndIn(await card.innerText());
  const path = (await card.getByRole('link').getAttribute('href')) ?? '';

  const before = await countMessages(page);
  await card.getByRole('button', { name: 'Thêm vào giỏ' }).click();
  const proposal = await answered(page, before);
  await expect(proposal).toContainText(name);
  await confirmAction(page, 'Thêm vào giỏ');

  await open(page, '/vi/cart');
  await expect(page.getByRole('main')).toContainText(name);
  await open(page, path);
  await expect(page.getByRole('main')).toContainText(priceVnd.toLocaleString('vi-VN'));
});

test('a product page hands its model to the assistant', async ({ page }) => {
  await open(page, '/vi/cua-hang');
  await page.getByRole('main').locator('.product-tile-name').first().click();
  await expect(page).toHaveURL(/\/san-pham\//);
  const name = await page.getByRole('heading', { level: 1 }).first().innerText();
  await page.getByRole('button', { name: /Hỏi trợ lý|Hỏi về mô hình/ }).click();
  await expect(page.getByLabel('Tin nhắn cho trợ lý')).not.toHaveValue('');
  const answer = await send(page);
  await expect(answer).not.toBeEmpty();
  await expect(page.getByRole('log', { name: 'Cuộc trò chuyện với trợ lý' })).toContainText(name);
});

test('the assistant shows a customer their own orders, and nobody else’s', async ({ page }, { project }) => {
  await signIn(page, project.name);
  const mine = await page.request.get('/api/v1/orders?perPage=1');
  expect(mine.status()).toBe(200);
  const [{ id, totalVnd }] = ((await mine.json()) as { items: [{ id: number; totalVnd: number }] }).items;
  await open(page, '/vi/assistant');
  await expect(await send(page, `đơn hàng ${id}`)).toContainText(`#${id}`);
  await expect(await send(page, 'Cho tôi xem các đơn hàng của tôi')).not.toBeEmpty();

  const other = await page.request.post('/api/v1/auth/login', {
    data: { email: 'customer3@example.com', password: 'Customer@123' },
  });
  expect(other.status()).toBe(200);
  await open(page, '/vi/assistant');
  await expect(await send(page, `đơn hàng ${id}`)).not.toContainText(totalVnd.toLocaleString('vi-VN'));
});

test('a guest signs in before the assistant saves anything for them; a customer writes to the shop', async ({ page }, {
  project,
}) => {
  await open(page, '/vi/assistant');
  const found = await send(page, 'Tìm mô hình dưới 5 triệu còn hàng');
  const href = await found.locator('.agent-product-card').getByRole('link').first().getAttribute('href');
  const product = await page.request.get(`/api/v1/products/${href?.split('/').at(-1) ?? ''}`);
  const { id, name } = (await product.json()) as { id: number; name: string };
  const wish = `Lưu mô hình #${id} (${name}) vào danh sách yêu thích của tôi`;
  // With the card for signing in, or the way to that page: either is fine, a promise that it is saved is not.
  const refusal = await send(page, wish);
  await expect(refusal).toContainText(/đăng nhập|auth\/signin/i);
  await expect(refusal.getByRole('button', { name: 'Lưu yêu thích' })).toHaveCount(0);

  await signIn(page, project.name);
  await open(page, '/vi/assistant');
  await send(page, wish);
  await confirmAction(page, 'Lưu yêu thích');
  await open(page, '/vi/wishlist');
  await expect(page.getByRole('main')).toContainText(name);

  await open(page, '/vi/assistant');
  const draft = await send(page, 'Soạn giúp tôi lời nhắn cho cửa hàng: shop còn nhận giữ hàng cuối tuần này không?');
  await draft.getByLabel('Nội dung gửi cửa hàng').fill(`Lời nhắn thử từ trợ lý, ${project.name}`);
  await confirmAction(page, 'Gửi liên hệ');
});

test('an older proposal is no longer offered, and a new chat forgets the old one', async ({ page }) => {
  await open(page, '/vi/assistant');
  const found = await send(page, 'Tìm mô hình dưới 5 triệu còn hàng');
  const before = await countMessages(page);
  await found.getByRole('button', { name: 'Thêm vào giỏ' }).first().click();
  const proposal = await answered(page, before);
  await expect(proposal.locator('form')).toBeVisible();
  await send(page, 'xin chào');
  await expect(page.getByText(/Đề xuất trước đó/)).toBeVisible();

  await page.getByRole('button', { name: 'Chat mới' }).click();
  await page.getByRole('button', { name: 'Xóa chat' }).click();
  await expect(lastAnswer(page)).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Mình giúp gì được cho bạn?' })).toBeVisible();
});

test('rules of the shop come with the page they are from', async ({ page }) => {
  await open(page, '/vi/assistant');
  const answer = await send(page, 'Chính sách đổi trả của shop thế nào?');
  await answer.getByText(/^Nguồn trong cửa hàng/).click();
  await answer.locator('details').getByRole('link').first().click();
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
});
