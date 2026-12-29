import { generate } from 'otplib';
import { ApiClient, type ICookie } from './api-client.ts';

interface IAccount {
  readonly email: string;
  readonly password: string;
}

/** An authenticator app is set up once and a code works once, so a session serves every scenario of a run. */
const sessions = new Map<string, ApiClient>();
/** Of the authenticator apps, for the flows that enter a code later. */
const secrets = new Map<string, string>();

/** Goes on with a session that another process opened. */
export const resumeAdminSession = (baseUrl: string, { email }: IAccount, cookies: readonly ICookie[]): void => {
  sessions.set(email, new ApiClient(baseUrl, 'new', cookies));
};

/** Of an employee who signed in with `signInToAdmin`. */
export const secretOfApp = ({ email }: IAccount): string => secrets.get(email) ?? '';

/** The new server lets employees in with an authenticator app; this one is set up with the first sign-in. */
export const signInToAdmin = async (baseUrl: string, account: IAccount, now: Date): Promise<ApiClient> => {
  const known = sessions.get(account.email);
  if (known) return known;
  const client = new ApiClient(baseUrl, 'new');
  const setup = await client.request('POST', '/api/admin/auth/second-factor/setup', { body: account });
  const secret = setup.text('secret');
  secrets.set(account.email, secret);
  const code = await generate({ secret, epoch: Math.floor(now.getTime() / 1000) });
  await client.request('POST', '/api/admin/auth/second-factor/confirm', { body: { ...account, code } });
  // Some changes ask for the password again.
  const { password } = account;
  const { status } = await client.request('POST', '/api/admin/auth/step-up', { body: { password } });
  if (status !== 200) throw new Error(`${account.email} cannot sign in to the admin site (${status}).`);
  sessions.set(account.email, client);
  return client;
};
