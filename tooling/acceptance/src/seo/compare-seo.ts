/**
 * Opens every page of two sitemaps on both servers and reports what a search engine would see change:
 *
 *   pnpm seo --expected http://localhost:6150 --actual http://localhost:4000
 *
 * Exits with 1 when anything differs. `.artifacts/seo.json` keeps the full list.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { differences } from '../recording/differences.ts';
import { readPage, readSitemap } from './read-page.ts';

const AT_ONCE = 6;
const SHOWN = 40;

const { values } = parseArgs({ options: { expected: { type: 'string' }, actual: { type: 'string' } } });
const originOf = (name: 'expected' | 'actual'): string => {
  const address = values[name];
  if (address === undefined) throw new Error('Give both shops: --expected <url> --actual <url>');
  return new URL(address).origin;
};
const [expected, actual] = [originOf('expected'), originOf('actual')];

/** Without the address of the shop itself, which is the one thing that must differ. */
const get = async (origin: string, page: string) => {
  const response = await fetch(origin + page, { redirect: 'manual' });
  const body = (await response.text()).replaceAll(origin, '');
  return { status: response.status, location: (response.headers.get('location') ?? '').replace(origin, ''), body };
};

const pagesOf = async (origin: string): Promise<string[]> => {
  const sitemapAt = async (address: string): Promise<string[]> => {
    const { status, body } = await get(origin, address);
    if (status !== 200) throw new Error(`${origin}${address} answers ${status}.`);
    if (!body.includes('<sitemapindex')) return readSitemap(body).map((page) => page || '/');
    return (await Promise.all(readSitemap(body).map(sitemapAt))).flat();
  };
  const pages = await sitemapAt('/sitemap.xml');
  const elsewhere = pages.filter((page) => !page.startsWith('/'));
  if (elsewhere.length > 0) throw new Error(`The sitemap of ${origin} names another host: ${elsewhere[0]}`);
  return pages;
};

const factsOf = async (origin: string, page: string) => {
  const { status, location, body } = await get(origin, page);
  return { status, location, ...readPage(body) };
};

const [expectedPages, actualPages] = await Promise.all([pagesOf(expected), pagesOf(actual)]);
const report: Record<string, string[]> = {};
const [robots, newRobots] = await Promise.all([get(expected, '/robots.txt'), get(actual, '/robots.txt')]);
report['/robots.txt'] = differences(robots, newRobots);

const waiting = [...new Set([...expectedPages, ...actualPages])];
const total = waiting.length;
const work = async () => {
  for (let page = waiting.shift(); page !== undefined; page = waiting.shift()) {
    const inSitemap = { sitemap: expectedPages.includes(page) };
    const inNewSitemap = { sitemap: actualPages.includes(page) };
    const [before, after] = await Promise.all([factsOf(expected, page), factsOf(actual, page)]);
    report[page] = differences({ ...inSitemap, ...before }, { ...inNewSitemap, ...after });
  }
};
await Promise.all(Array.from({ length: AT_ONCE }, work));

const wrong = Object.entries(report).filter(([, found]) => found.length > 0);
for (const [page, found] of wrong.slice(0, SHOWN))
  process.stdout.write(`${page}\n${found.map((line) => `  ${line}\n`).join('')}`);
process.stdout.write(`${total} pages compared, ${wrong.length} differ\n`);
const reportFile = path.resolve(import.meta.dirname, '../../.artifacts/seo.json');
mkdirSync(path.dirname(reportFile), { recursive: true });
writeFileSync(reportFile, `${JSON.stringify(Object.fromEntries(wrong), undefined, 2)}\n`);
process.exitCode = wrong.length === 0 && total > 0 ? 0 : 1;
