import { expect } from '../test.ts';
import { openAi, test } from './desk.ts';
import { ANSWER_MS } from './targets.ts';

/** Its discount changes what every other coupon may take off, so it runs after the other flows. */
test('the agent finds something in the shop, and does it once the owner approved', async ({ page }) => {
  await openAi(page, '/inbox');
  await page.getByRole('button', { name: 'Chạy phát hiện ngay' }).click();
  await expect(page.getByText('Đã chạy lượt phát hiện.', { exact: true }).first()).toBeVisible({ timeout: ANSWER_MS });
  const proposals = page.getByRole('main').getByRole('table').getByRole('link');
  await expect(async () => {
    await page.reload();
    await expect(proposals.first()).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: ANSWER_MS * 3 });

  await proposals.first().click();
  await expect(page.getByRole('heading', { name: 'Cần bạn quyết định' })).toBeVisible();
  await page.getByLabel('Ghi chú').fill('Đồng ý chạy thử');
  await page.getByRole('button', { name: 'Duyệt phương án' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Duyệt' }).click();
  // Whoever leaves the page as soon as the agent has begun still gets what they approved.
  await expect(page.getByText(/^(Đang thực hiện|Đang đo lường|Đang rút kinh nghiệm|Đã đóng)$/).first()).toBeVisible({
    timeout: ANSWER_MS,
  });
  await expect(async () => {
    await openAi(page, '/audit?class=shop_change');
    const written = page.getByRole('row').filter({ hasText: 'Quản trị viên duyệt' });
    await expect(written.first()).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: ANSWER_MS });
});
