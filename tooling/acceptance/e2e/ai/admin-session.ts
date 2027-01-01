import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { type BrowserContext } from '@playwright/test';
import { signInToAdmin } from '../../src/recording/admin-sign-in.ts';
import { ApiClient, type ICookie } from '../../src/recording/api-client.ts';
import { OWNER, SHOP_URL } from './targets.ts';

const FILE = path.resolve(import.meta.dirname, '../../.artifacts/sessions/ai-owner.json');

const savedCookies = async (): Promise<ICookie[]> => JSON.parse(await readFile(FILE, 'utf8')) as ICookie[];

/** The owner sets up an authenticator app once per database, so later runs go on with the session of the first. */
// eslint-disable-next-line no-restricted-syntax -- Playwright reads the default export.
export default async (): Promise<void> => {
  const saved = await savedCookies().catch(() => undefined);
  if (saved) {
    const { status } = await new ApiClient(SHOP_URL, 'new', saved).request('GET', '/api/admin/orders?perPage=1');
    if (status === 200) return;
  }
  const client = await signInToAdmin(SHOP_URL, OWNER, new Date()).catch((error: unknown) => {
    throw new Error('The owner cannot sign in. Start the shop with `pnpm dev --reset`.', { cause: error });
  });
  await mkdir(path.dirname(FILE), { recursive: true });
  await writeFile(FILE, JSON.stringify(client.listCookies()));
};

export const continueAsOwner = async (context: BrowserContext): Promise<void> => {
  const lines = (await savedCookies()).map(({ name, value }) => `${name}=${value}; Path=/; Secure; SameSite=Strict`);
  await context.addInitScript(`for (const line of ${JSON.stringify(lines)}) document.cookie = line;`);
};
