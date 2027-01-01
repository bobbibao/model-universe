import { type Page } from '@playwright/test';
import { expect } from '../test.ts';
import { openAi, test } from './desk.ts';
import { ANSWER_MS, SHOP_URL } from './targets.ts';

const SLOW_STOCK = /^Hàng tồn lâu/;
const RETURNS = /^Tỷ lệ đổi trả cao/;

const detect = async (page: Page): Promise<void> => {
  await openAi(page, '/inbox');
  await page.getByRole('button', { name: 'Chạy phát hiện ngay' }).click();
  await expect(page.getByText('Đã chạy lượt phát hiện.', { exact: true }).first()).toBeVisible({ timeout: ANSWER_MS });
};

/** The agent works in the background, so its list is looked at again until the proposal is there. */
const openFrom = async (page: Page, path: string, title: RegExp): Promise<void> => {
  const proposal = page.getByRole('main').getByRole('table').getByRole('link', { name: title }).first();
  await expect(async () => {
    await openAi(page, path);
    await expect(proposal).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: ANSWER_MS * 3 });
  await proposal.click();
};

const sectionOf = (page: Page, title: string) =>
  page.locator('section').filter({ has: page.getByRole('heading', { name: title, exact: true }) });

const decide = async (page: Page, button: string, answer: string): Promise<void> => {
  await page.getByRole('button', { name: button, exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: answer, exact: true }).click();
};

/** Its discount changes what every other coupon may take off, so it runs after the other flows. */
test('the agent finds, proposes, acts once the owner agreed, measures and learns', async ({ page }) => {
  await detect(page);
  await openFrom(page, '/inbox', SLOW_STOCK);
  await expect(sectionOf(page, 'Phân tích')).toBeVisible();
  await page.getByLabel('Mức giảm (%)').fill('25');
  await page.getByLabel('Ghi chú').fill('Đồng ý chạy thử');
  await page.getByRole('button', { name: 'Duyệt phương án' }).click();
  await expect(page.getByRole('alertdialog')).toContainText(/Mức giảm \(%\): \d+ → 25/);
  await page.getByRole('alertdialog').getByRole('button', { name: 'Duyệt' }).click();
  // Whoever leaves the page as soon as the agent has begun still gets what they approved.
  await expect(page.getByText(/^(Đang thực hiện|Đang đo lường|Đang rút kinh nghiệm|Đã đóng)$/).first()).toBeVisible({
    timeout: ANSWER_MS,
  });
  const approvedAt = Date.now();
  const address = page.url();

  await openFrom(page, '/inbox', RETURNS);
  await page.getByLabel('Ghi chú').fill('Nhà cung cấp in sai bảng kích thước; sẽ đổi nhà cung cấp.');
  await decide(page, 'Từ chối', 'Từ chối');
  await expect(page.getByText('Bị từ chối').first()).toBeVisible({ timeout: ANSWER_MS });

  await openAi(page, '/audit?class=shop_change');
  const written = page.getByRole('row').filter({ hasText: 'Quản trị viên duyệt' });
  await expect(written.filter({ hasText: 'discount' }).first()).toBeVisible();
  await page.goto(address);
  const done = sectionOf(page, 'Thao tác đã thực hiện');
  await expect(done).toContainText('Giảm 25%');
  await page.goto(`${SHOP_URL}/vi/uu-dai`);
  await expect(page.getByRole('main')).toContainText('25%');

  // `pnpm dev` lets the agent measure a minute after a change.
  await page.waitForTimeout(Math.max(0, approvedAt + 65_000 - Date.now()));
  await detect(page);
  await openFrom(page, '/impact', SLOW_STOCK);
  await expect(sectionOf(page, 'Kết quả đo lường')).toBeVisible();
  await expect(sectionOf(page, 'Bài học')).toBeVisible();
});
