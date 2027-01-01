import { type Page } from '@playwright/test';
import { expect, expectToFit } from '../test.ts';
import { openAi, test } from './desk.ts';
import { ANSWER_MS } from './targets.ts';

const AI_PAGES = [
  ...['', '/inbox', '/copilot', '/tasks', '/activity', '/growth', '/campaigns', '/market', '/impact'],
  ...['/assistant', '/knowledge', '/mcp', '/audit', '/settings'],
];

/** Asks the copilot in a new chat and waits until it is the turn of the owner again. */
const askCopilot = async (page: Page, question: string): Promise<void> => {
  await openAi(page, '/copilot');
  await page.getByLabel('Câu hỏi hoặc công việc').fill(question);
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
  await untilTurn(page);
};

const untilTurn = async (page: Page): Promise<void> => {
  const chat = page.getByRole('log', { name: 'Cuộc trò chuyện' });
  await expect(chat.getByText('Trợ lý: ').first()).toBeAttached({ timeout: ANSWER_MS * 2 });
  await expect(page.getByRole('button', { name: 'Dừng' })).toBeHidden({ timeout: ANSWER_MS * 2 });
  await expect(chat.getByRole('alert')).toBeHidden();
};

test('every page of the AI area opens and reaches the agent', async ({ page }) => {
  for (const path of AI_PAGES) {
    await openAi(page, path);
    await expect(page.getByText(/[Cc]hưa kết nối/), path).toBeHidden();
    await expect(page.getByRole('main').getByRole('alert'), path).toHaveCount(0);
    await expectToFit(page, path);
  }
});

test('the copilot answers with the figures of the shop', async ({ page }) => {
  await openAi(page, '/copilot');
  await page.getByRole('button', { name: 'Doanh thu tháng này thế nào?' }).click();
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
  await untilTurn(page);
  await expect(page.getByRole('log', { name: 'Cuộc trò chuyện' })).toContainText(/[\d.]+\s*(₫|đ|VND|đồng)/);
});

const couponOf = (code: string, percent: number): string =>
  `Tạo mã giảm giá ${code}, giảm ${percent}% cho đơn từ 500.000 ₫, tên "Giảm ${percent}% cho đơn từ 500.000 ₫", dùng trong 7 ngày.`;

test('a coupon that leaves too little profit is not even proposed', async ({ page }, { project }) => {
  const code = `AI-L${project.name === 'phone' ? 'DT' : 'MT'}${String(Date.now()).slice(-6)}`;
  await askCopilot(page, couponOf(code, 45));
  await expect(page.getByRole('region', { name: 'Cần bạn duyệt' })).toBeHidden();
});

interface IGoods {
  readonly sku: string;
  readonly slug: string;
  readonly stock: number;
  readonly salePriceVnd: number;
  readonly importPriceVnd: number | null;
  readonly discountPercent: number;
  readonly receivedAt: string;
}

/** New arrivals are never discounted. */
const NEW_MS = 45 * 24 * 60 * 60 * 1000;

/**
 * Goods in stock at their usual price, with room for a discount. Not the last unit: the slow goods of the sample shop are
 * single ones, `inbox.spec.ts` lowers their price, and the agent does that once in 30 days.
 */
const goodsWithRoom = async (page: Page): Promise<IGoods[]> => {
  await openAi(page, '');
  const { items } = await page.evaluate(async () => {
    const answer = await fetch('/api/v1/admin/products?perPage=100');
    return (await answer.json()) as { items: IGoods[] };
  });
  return items.filter(
    ({ stock, salePriceVnd, importPriceVnd, discountPercent, receivedAt }) =>
      Date.now() - Date.parse(receivedAt) > NEW_MS &&
      stock > 1 &&
      discountPercent === 0 &&
      importPriceVnd !== null &&
      importPriceVnd < salePriceVnd * 0.65,
  );
};

test('the copilot changes a price only after the owner said yes, and the owner can take it back', async ({ page }, {
  project,
}) => {
  const goods = (await goodsWithRoom(page))[project.name === 'phone' ? 0 : 1];
  if (!goods) throw new Error('No product of the sample shop has room for a discount.');
  const { sku, slug, salePriceVnd } = goods;
  const question = `Giảm giá 5% cho mẫu ${sku} trong 7 ngày.`;
  const card = page.getByRole('region', { name: 'Cần bạn duyệt' });
  /** What a visitor of the shop pays now. */
  const priceVnd = async (): Promise<number> =>
    ((await (await page.request.get(`/api/v1/products/${slug}`)).json()) as IGoods).salePriceVnd;

  await askCopilot(page, question);
  await expect(card).toContainText(sku);
  await card.getByRole('radio', { name: 'Từ chối' }).check();
  await card.getByRole('button', { name: 'Gửi quyết định' }).click();
  await expect(card).toBeHidden({ timeout: ANSWER_MS });
  await untilTurn(page);
  expect(await priceVnd()).toBe(salePriceVnd);

  await askCopilot(page, question);
  await expect(card).toContainText(sku);
  expect(await priceVnd(), 'before the owner said yes').toBe(salePriceVnd);
  await card.getByRole('button', { name: 'Gửi quyết định' }).click();
  await expect(card).toBeHidden({ timeout: ANSWER_MS });
  await untilTurn(page);
  await expect.poll(priceVnd).toBeLessThan(salePriceVnd);

  // From the chat to the log of what it changed, and back.
  const chatId = new URL(page.url()).searchParams.get('chat') ?? '';
  await openAi(page, `/audit?q=${chatId}`);
  const written = page.getByRole('row').filter({ hasText: 'Giảm giá sản phẩm' });
  await written.getByRole('link').click();
  await expect(page).toHaveURL(new RegExp(`/ai/copilot\\?chat=${chatId}`));
  await page.goBack();
  await written.getByRole('button', { name: /^Hoàn tác/ }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Hoàn tác' }).click();
  await expect(page.getByText('Đã hoàn tác.', { exact: true }).first()).toBeVisible();
  await expect.poll(priceVnd).toBe(salePriceVnd);
});

test('a task of the copilot reaches the list of the staff, who finish it', async ({ page }) => {
  await askCopilot(page, 'Tạo công việc cho bộ phận hàng hóa: chụp lại ảnh cho mẫu bán chậm, hạn 3 ngày.');
  const card = page.getByRole('region', { name: 'Cần bạn duyệt' });
  if (await card.isVisible()) {
    await card.getByRole('button', { name: 'Gửi quyết định' }).click();
    await expect(card).toBeHidden({ timeout: ANSWER_MS });
    await untilTurn(page);
  }
  await openAi(page, '/tasks');
  const finish = page.getByRole('button', { name: /^Đánh dấu xong: .*ảnh/i });
  await expect(finish.first()).toBeVisible();
  const open = await finish.count();
  await finish.first().click();
  await expect(finish).toHaveCount(open - 1);
});

test('the owner closes and opens what the AI may do', async ({ page }, { project }) => {
  test.skip(project.name === 'phone', 'The settings belong to the whole shop.');
  await openAi(page, '/settings');
  const switches = page.getByRole('main').getByRole('switch');
  const first = switches.first();
  const isOnBefore = await first.isChecked();
  await first.click();
  await expect(first).toBeChecked({ checked: !isOnBefore });
  await page.reload();
  await expect(first).toBeChecked({ checked: !isOnBefore });
  await first.click();
  await expect(first).toBeChecked({ checked: isOnBefore });
});
