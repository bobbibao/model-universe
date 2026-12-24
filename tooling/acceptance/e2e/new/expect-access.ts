import { type Page } from '@playwright/test';
import axe from 'axe-core';
import { expect } from '../test.ts';

/** What a machine can tell about WCAG 2.2 AA. The order of the keyboard and the words are checked by people. */
const RULES = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'];
const FIND_BARRIERS = `axe.run(document, { runOnly: ${JSON.stringify(RULES)}, resultTypes: ['violations'] }).then(
  ({ violations }) => violations.flatMap(({ id, nodes }) =>
    nodes.map(({ target, html, failureSummary }) => [id, target.join(' '), html.slice(0, 200), failureSummary].join(' | '))))`;

/** A button that fades to its colour is measured at the end of it. What does not end soon is not waited for. */
const FADES = `Promise.race([
  Promise.allSettled(document.getAnimations().map(({ finished }) => finished)),
  new Promise((resolve) => setTimeout(resolve, 500)),
]).then(() => {})`;

/** Every barrier of a run is listed, not only the first. */
export const expectAccess = async (page: Page, place: string): Promise<void> => {
  await page.evaluate(axe.source);
  await page.evaluate(FADES);
  expect.soft(await page.evaluate<string[]>(FIND_BARRIERS), place).toEqual([]);
};
