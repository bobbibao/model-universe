import { type Page } from '@playwright/test';
import { expect, test as base } from '../test.ts';
import { continueAs } from './admin-session.ts';

/** What other flows order meanwhile is told in a corner, which may lie over the next button. */
export const closeNews = async (desk: Page): Promise<void> => {
  const news = desk.getByRole('region', { name: 'Thông báo' }).getByRole('listitem');
  const fromOthers = news.filter({ has: desk.getByRole('button', { name: /^Mở/ }) }).first();
  const close = fromOthers.getByRole('button', { name: 'Đóng thông báo' });
  // Another order may be told as soon as this one is closed.
  await desk.addLocatorHandler(fromOthers, () => close.click({ timeout: 2000 }).catch(() => undefined), {
    noWaitAfter: true,
  });
};

/** `page` is the window of a customer, `desk` that of an admin at the same time, each with cookies of its own. */
export const test = base.extend<{ desk: Page }>({
  desk: async ({ browser }, use, { project }) => {
    const { baseURL, viewport, hasTouch, locale, timezoneId } = project.use;
    const context = await browser.newContext({
      ...(baseURL && { baseURL }),
      ...(viewport !== undefined && { viewport }),
      ...(hasTouch !== undefined && { hasTouch }),
      ...(locale && { locale }),
      ...(timezoneId && { timezoneId }),
    });
    await continueAs(context, 'finance');
    await context.route(
      ({ hostname }) => !['localhost', '127.0.0.1'].includes(hostname),
      (route) => route.abort(),
    );
    const desk = await context.newPage();
    await closeNews(desk);
    const errors: string[] = [];
    desk.on('pageerror', ({ message }) => errors.push(message));
    await use(desk);
    await context.close();
    expect(errors, 'errors thrown by the admin site').toEqual([]);
  },
});
