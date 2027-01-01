import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { type BrowserContext } from '@playwright/test';
import { generate } from 'otplib';
import { resumeAdminSession, secretOfApp, signInToAdmin } from '../../src/recording/admin-sign-in.ts';
import { type ICookie } from '../../src/recording/api-client.ts';
import { ACCOUNTS } from '../../src/shop/environment.ts';
import { STORE_URL } from './targets.ts';

/** Every page of the menu. */
export const ADMIN_PAGES = [
  ...['dashboard', 'analytics', 'finance', 'finance/refunds', 'alerts', 'incidents', 'audit'],
  ...['products', 'products/create', 'products/report', 'products/conditions', 'categories', 'stock', 'suppliers'],
  ...['parts', 'parts/new', 'parts/categories', 'parts/models', 'parts/stock'],
  ...['orders', 'orders/new', 'returns', 'reservations', 'shipping', 'shipping/print'],
  ...['customers', 'contacts', 'loyalty', 'coupons', 'recommendations'],
  ...['buyback', 'pawn', 'partners', 'partner-listings', 'commerce/policies'],
  ...['pricing', 'pricing/approvals', 'pricing/reconciliation', 'sales', 'free-shipping', 'gifts', 'marketing'],
  'ai/connections',
];

const EMPLOYEES = ['admin', 'finance', 'staff'] as const;
type Employee = (typeof EMPLOYEES)[number];

interface ISavedSession {
  readonly cookies: readonly ICookie[];
  /** Of the authenticator app. */
  readonly secret: string;
}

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
    const session: ISavedSession = { cookies: client.listCookies(), secret: secretOfApp(ACCOUNTS[employee]) };
    await writeFile(fileOf(employee), JSON.stringify(session));
  }
};

const sessionOf = async (employee: Employee): Promise<ISavedSession> =>
  JSON.parse(await readFile(fileOf(employee), 'utf8')) as ISavedSession;

/** What the authenticator app of an employee shows now. */
export const codeOfApp = async (employee: Employee): Promise<string> =>
  generate({ secret: (await sessionOf(employee)).secret });

/** For the requests that prepare a flow. */
export const resume = async (employee: Employee): Promise<void> => {
  resumeAdminSession(STORE_URL, ACCOUNTS[employee], (await sessionOf(employee)).cookies);
};

/** The site asks the server only from its scripts, so a cookie that is written before them is early enough. */
export const continueAs = async (context: BrowserContext, employee: Employee): Promise<void> => {
  const lines = (await sessionOf(employee)).cookies.map(
    ({ name, value }) => `${name}=${value}; Path=/; Secure; SameSite=Strict`,
  );
  await context.addInitScript(`for (const line of ${JSON.stringify(lines)}) document.cookie = line;`);
};
