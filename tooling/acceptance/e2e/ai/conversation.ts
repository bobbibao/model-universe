import { type Locator, type Page } from '@playwright/test';
import { expect } from '../test.ts';
import { ANSWER_MS, customerOf } from './targets.ts';

export const signIn = async (page: Page, width: string): Promise<void> => {
  const answer = await page.request.post('/api/v1/auth/login', { data: customerOf(width) });
  expect(answer.status(), `sign in on the ${width}`).toBe(200);
};

/** The button in the corner; phones have the assistant in their navigation. */
export const openAssistant = async (page: Page): Promise<void> => {
  const launcher = page.getByRole('button', { name: 'Mở trợ lý chọn kit' });
  if (await launcher.isVisible()) await launcher.click();
  else
    await page
      .getByRole('navigation', { name: 'Điều hướng nhanh' })
      .getByRole('button', { name: /[Tt]rợ lý/ })
      .click();
  await expect(page.getByLabel('Tin nhắn cho trợ lý')).toBeVisible();
};

export const lastAnswer = (page: Page): Locator =>
  page.getByRole('log', { name: 'Cuộc trò chuyện với trợ lý' }).getByRole('article').last();

/** Presses the arrow and waits for the whole answer. The question may be in the field already. */
export const send = async (page: Page, question?: string): Promise<Locator> => {
  const said = page.getByRole('log', { name: 'Cuộc trò chuyện với trợ lý' }).locator('> article');
  const before = await said.count();
  if (question !== undefined) await page.getByLabel('Tin nhắn cho trợ lý').fill(question);
  await page.getByRole('button', { name: 'Gửi tin nhắn' }).click();
  return answered(page, before);
};

/** The question and its answer are both there, and nothing went wrong. */
export const answered = async (page: Page, before: number): Promise<Locator> => {
  const said = page.getByRole('log', { name: 'Cuộc trò chuyện với trợ lý' }).locator('> article');
  const problem = page.locator('.agent-error-box');
  await expect(async () => {
    expect(await problem.count(), 'the assistant says it cannot answer').toBe(0);
    expect(await said.count()).toBeGreaterThanOrEqual(before + 2);
  }).toPass({ timeout: ANSWER_MS });
  return said.last();
};

export const countMessages = (page: Page): Promise<number> =>
  page.getByRole('log', { name: 'Cuộc trò chuyện với trợ lý' }).locator('> article').count();

/** Presses the button of the card the assistant prepared last; the conversation then says that it is done. */
export const confirmAction = async (page: Page, label: string): Promise<void> => {
  const chat = page.getByRole('log', { name: 'Cuộc trò chuyện với trợ lý' });
  await chat.locator('form').getByRole('button', { name: label, exact: true }).click();
  await expect(chat.getByText(`✓ ${label} — đã thực hiện`).last()).toBeVisible();
};

export const vndIn = (text: string): number => {
  const amount = /([\d.]+)\s*₫/.exec(text)?.[1];
  if (amount === undefined) throw new Error(`No amount in "${text}".`);
  return Number(amount.replaceAll('.', ''));
};
