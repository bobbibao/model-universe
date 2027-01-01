import { type Page } from '@playwright/test';
import axe from 'axe-core';
import { expect } from '../test.ts';

/** What a machine can tell about WCAG 2.2 AA. The order of the keyboard and the words are checked by people. */
const RULES = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];

/**
 * The storefront looks like the first shop, whose colours are too light in these places. Everything else of them is
 * checked, and so is the contrast of every other text.
 */
const TODAYS_LIGHT_TEXTS = [
  // Goods: the rating, the struck price, the dates of a sale, the number of results.
  ...['.product-tile-rating *', '.price-tag s', '.sale-section-label > span', '.store-pagination-summary > span'],
  // One product: its facts, what is in the box and what is in stock.
  ...['.product-specifications :is(dt, .text-success)', '.product-checklist small'],
  // The home page and the guides.
  ...['.sv-num', 'a.text-primary', '.studio-about-values p'],
  // The account.
  ...['.account-section-heading > *', '.account-service-links span', '.store-workspace-heading-copy > p'],
  ...['.order-state', '.delivery-eta > small', '.shipment-timeline .is-latest strong'],
  ...['.address-book-header p', '.address-book-count', '.address-book-policy', '.address-book-empty > p'],
  // Quiet lines of the notices and the requests, and the steps of a pledge.
  ...['.text-slate-400', '.text-slate-500', '.qv-summary-steps li'],
  // A refusal on its own pale red.
  '[role=alert].text-danger',
] as const;

const findBarriers = (lightTexts: readonly string[]): string => `axe
  .run(document, { runOnly: ${JSON.stringify(RULES)}, resultTypes: ['violations'] })
  .then(({ violations }) => violations.flatMap(({ id, nodes }) =>
    nodes
      .filter(({ target }) => {
        const known = ${JSON.stringify(lightTexts.join(','))};
        return id !== 'color-contrast' || known === '' || !document.querySelector(target.at(-1))?.matches(known);
      })
      .map(({ target, html, failureSummary }) => [id, target.join(' '), html.slice(0, 200), failureSummary].join(' | '))))`;

/**
 * What fades in is measured at its end, also what appears while the page is measured: the reminder of a review comes
 * after its answer and waits 0.6 s. A style sheet made by a script needs no exception in the content security policy.
 */
const STILL = `(() => {
  const still = new CSSStyleSheet();
  still.replaceSync(
    '*, ::before, ::after { animation-delay: 0s !important; animation-duration: 0s !important; transition: none !important }',
  );
  document.adoptedStyleSheets.push(still);
})()`;

/** What a script moves is waited for, unless it does not end soon. */
const FADES = `Promise.race([
  Promise.allSettled(document.getAnimations().map(({ finished }) => finished)),
  new Promise((resolve) => setTimeout(resolve, 500)),
]).then(() => {})`;

const expectNone = async (page: Page, place: string, lightTexts: readonly string[]): Promise<void> => {
  await page.evaluate(axe.source);
  await page.evaluate(STILL);
  await page.evaluate(FADES);
  expect.soft(await page.evaluate<string[]>(findBarriers(lightTexts)), place).toEqual([]);
};

/** Every barrier of a run is listed, not only the first. */
export const expectAccess = (page: Page, place: string): Promise<void> => expectNone(page, place, []);

/** The same on a page of the storefront, but for the light texts of the first shop. */
export const expectShopAccess = (page: Page, place: string): Promise<void> =>
  expectNone(page, place, TODAYS_LIGHT_TEXTS);
