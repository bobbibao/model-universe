import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { type BrowserContext } from '@playwright/test';
import { resumeAdminSession, signInToAdmin } from '../../src/recording/admin-sign-in.ts';
import { type ICookie } from '../../src/recording/api-client.ts';
import { ACCOUNTS } from '../../src/shop/environment.ts';
import { STORE_URL } from './targets.ts';

/** Every page of the menu. */
export const ADMIN_PAGES = [
  ...['dashboard', 'analytics', 'finance', 'finance/refunds', 'alerts', 'incidents', 'audit'],
  ...['products', 'products/create', 'products/report', 'products/conditions', 'categories', 'stock', 'suppliers'],
  ...['orders', 'orders/new', 'returns', 'reservations', 'shipping', 'shipping/print'],
  ...['customers', 'contacts', 'loyalty', 'coupons', 'recommendations'],
  ...['buyback', 'pawn', 'partners', 'partner-listings', 'commerce/policies'],
  ...['pricing', 'pricing/approvals', 'pricing/reconciliation', 'sales', 'marketing'],
  'ai/connections',
];

const EMPLOYEES = ['admin', 'finance', 'staff'] as const;
type Employee = (typeof EMPLOYEES)[number];

const fileOf = (employee: Employee): string =>
  path.resolve(import.meta.dirname, `../../.artifacts/sessions/${employee}.json`);

/**
 * Run once after the shop was opened, on a database where nobody has an authenticator app yet: an app is set up once, so
 * the browsers of all flows go on with the sessions of that moment.
 */
export const saveAdminSessions = async (): Promise<void> => {
  for (const employee of EMPLOYEES) {
    const client = await signInToAdmin(STORE_URL, ACCOUNTS[employee], new Date());
    await mkdir(path.dirname(fileOf(employee)), { recursive: true });
    await writeFile(fileOf(employee), JSON.stringify(client.listCookies()));
  }
};

const cookiesOf = async (employee: Employee): Promise<ICookie[]> =>
  JSON.parse(await readFile(fileOf(employee), 'utf8')) as ICookie[];

/** For the requests that prepare a flow. */
export const resume = async (employee: Employee): Promise<void> => {
  resumeAdminSession(STORE_URL, ACCOUNTS[employee], await cookiesOf(employee));
};

/** The site asks the server only from its scripts, so a cookie that is written before them is early enough. */
export const continueAs = async (context: BrowserContext, employee: Employee): Promise<void> => {
  const lines = (await cookiesOf(employee)).map(
    ({ name, value }) => `${name}=${value}; Path=/; Secure; SameSite=Strict`,
  );
  await context.addInitScript(`for (const line of ${JSON.stringify(lines)}) document.cookie = line;`);
};
