import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import type { Response } from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { GOOGLE_OPTIONS } from '#modules/customers/identity/infrastructure/google/google-options.interface.js';
import { type Claims, startFakeGoogle } from '#test/fakes/fake-google.js';
import { createIdentityTestbed } from '#test/fakes/identity-testbed.js';

const FAILED = '/vi/auth/signin?google=failed';

let google: Awaited<ReturnType<typeof startFakeGoogle>>;
let testbed: Awaited<ReturnType<typeof createIdentityTestbed>>;
beforeAll(async () => {
  google = await startFakeGoogle();
  testbed = await createIdentityTestbed([], (builder) =>
    builder.overrideProvider(GOOGLE_OPTIONS).useValue(google.options),
  );
});
afterAll(async () => {
  await testbed.app.close();
  await google.stop();
});
afterEach(() => {
  vi.restoreAllMocks();
});

const start = (query: object = {}, address = testbed.nextAddress()) =>
  testbed.http().get('/api/auth/google').query(query).set('X-Forwarded-For', address);
const callback = (query: object, cookie?: string, address = testbed.nextAddress()) =>
  testbed
    .http()
    .get('/api/auth/google/callback')
    .query(query)
    .set({ 'X-Forwarded-For': address, ...(cookie !== undefined && { Cookie: cookie }) });
const cookieNamed = (response: Response, name: string) =>
  response.get('Set-Cookie')?.find((cookie) => cookie.startsWith(`${name}=`));
const flowOf = (response: Response) => cookieNamed(response, 'google_auth_flow')?.split(';')[0] ?? '';
const sessionOf = (response: Response) => cookieNamed(response, 'access_token')?.split(';')[0];
const me = (cookie = '') => testbed.http().get('/api/v1/auth/me').set('Cookie', cookie);

/** Up to the moment Google sends the browser back. */
const chooseAccount = async (claims: Claims, query?: object) => {
  const started = await start(query);
  return { answer: await google.choose(started.headers.location!, claims), cookie: flowOf(started) };
};
const signIn = async (claims: Claims, query?: object) => {
  const { answer, cookie } = await chooseAccount(claims, query);
  return callback(answer, cookie);
};
const findUsers = (email: string) =>
  testbed.sequelize.query<{ id: number; google_subject: string | null; role: string; first_name: string }>(
    'SELECT id, google_subject, role, first_name FROM identity."user" WHERE email = :email',
    { type: QueryTypes.SELECT, replacements: { email } },
  );
const expectFailure = (response: Response) => {
  expect(response.status).toBe(302);
  expect(response.headers.location).toBe(FAILED);
  expect(sessionOf(response)).toBeUndefined();
};
const gmail = () => `${randomUUID()}@gmail.com`;

describe('starting', () => {
  it('sends the browser to Google and keeps the challenge in a cookie for the callback only', async () => {
    const response = await start();
    expect(response.status).toBe(302);
    expect(response.headers.location).toMatch(/^https:\/\/google\.example\/choose\?/);
    expect(response.headers).toMatchObject({ 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
    expect(cookieNamed(response, 'google_auth_flow')).toMatch(
      /^google_auth_flow=[^;]+; Max-Age=600; Path=\/api\/auth\/google; Expires=.*; HttpOnly; Secure; SameSite=Lax$/,
    );
  });

  it('and the callback are limited to thirty requests per address each', async () => {
    const address = '198.51.100.30';
    for (let index = 0; index < 30; index++) expect((await start({}, address)).status).toBe(302);
    expect((await start({}, address)).body).toMatchObject({ reason: 'TOO_MANY_REQUESTS' });
    for (let index = 0; index < 30; index++) expectFailure(await callback({}, undefined, address));
    expect((await callback({}, undefined, address)).status).toBe(429);
  });
});

describe('coming back', () => {
  it('links an existing Gmail account, opens a session and returns to the page', async () => {
    const { id, email } = await testbed.addUser({ email: gmail() });
    const response = await signIn({ sub: `google-${id}`, email }, { locale: 'en', redirect: '/en/cart' });
    expect(response.status).toBe(302);
    expect(response.headers).toMatchObject({
      location: '/en/cart',
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
    });
    expect(cookieNamed(response, 'google_auth_flow')).toMatch(
      /^google_auth_flow=; Path=\/api\/auth\/google; Expires=Thu, 01 Jan 1970/,
    );
    const { body } = await me(sessionOf(response));
    expect(body).toMatchObject({ user: { id, email } });
    expect(JSON.stringify(body)).not.toMatch(/google|password|sessionVersion/i);
    expect(await findUsers(email)).toMatchObject([{ google_subject: `google-${id}` }]);
    // The password still works.
    expect((await testbed.signIn(email)).status).toBe(200);
  });

  it('creates a customer for a new identity and knows them by it, also under a new email address', async () => {
    const sub = randomUUID();
    const email = `${sub}@example.com`;
    const first = await signIn({ sub, email }, { locale: 'en' });
    expect(first.headers.location).toBe('/en/');
    expect((await me(sessionOf(first))).body).toMatchObject({
      user: { email, role: 'USER', firstName: 'Khách hàng', lastName: '', phone: null },
    });
    const second = await signIn({ sub, email: gmail(), given_name: 'Khác' });
    expect(second.headers.location).toBe('/vi/');
    expect((await me(sessionOf(second))).body).toMatchObject({ user: { email, firstName: 'Khách hàng' } });
  });

  it('gives an admin only a customer session', async () => {
    const { id, email } = await testbed.addUser({ email: gmail(), role: 'ADMIN', scopes: ['finance'] });
    const response = await signIn({ email });
    expect(response.headers.location).toBe('/vi/');
    expect(response.get('Set-Cookie')?.join()).not.toContain('__Host-mu_admin');
    const sessions = await testbed.sequelize.query('SELECT audience FROM identity.session WHERE user_id = :id', {
      type: QueryTypes.SELECT,
      replacements: { id },
    });
    expect(sessions).toEqual([{ audience: 'shop' }]);
    expect(await findUsers(email)).toMatchObject([{ role: 'ADMIN' }]);
  });

  it('does not link an address Google does not speak for, except of a Workspace', async () => {
    const { email } = await testbed.addUser();
    expectFailure(await signIn({ email }));
    expect(await findUsers(email)).toMatchObject([{ google_subject: null }]);
    expect(sessionOf(await signIn({ email, hd: 'example.com' }))).toBeDefined();
  });

  it('refuses a locked account, linked or not', async () => {
    const { id, email } = await testbed.addUser({ email: gmail() });
    const sub = randomUUID();
    await testbed.updateUser(id, 'is_active = false');
    expectFailure(await signIn({ sub, email }));
    expect(await findUsers(email)).toMatchObject([{ google_subject: null }]);
    await testbed.updateUser(id, `google_subject = '${sub}'`);
    expectFailure(await signIn({ sub, email }));
  });

  it('never moves an account to another identity', async () => {
    const { email } = await testbed.addUser({ email: gmail() });
    await signIn({ sub: 'first', email });
    expectFailure(await signIn({ sub: 'second', email }));
    expect(await findUsers(email)).toMatchObject([{ google_subject: 'first' }]);
  });
});

describe('at the same time', () => {
  it('one new person in many tabs gets one account and every tab a session', async () => {
    const claims = { sub: randomUUID(), email: gmail() };
    const tabs = await Promise.all(Array.from({ length: 5 }, () => chooseAccount(claims)));
    const responses = await Promise.all(tabs.map(({ answer, cookie }) => callback(answer, cookie)));
    for (const response of responses) expect(sessionOf(response)).toBeDefined();
    expect(await findUsers(claims.email)).toHaveLength(1);
  });

  it('two identities with one address: only one gets the account', async () => {
    const { email } = await testbed.addUser({ email: gmail() });
    const people = await Promise.all([1, 2].map(() => chooseAccount({ sub: randomUUID(), email })));
    const responses = await Promise.all(people.map(({ answer, cookie }) => callback(answer, cookie)));
    expect(responses.filter((response) => sessionOf(response) !== undefined)).toHaveLength(1);
  });

  it('the same callback twice, or again later, opens one session', async () => {
    const { answer, cookie } = await chooseAccount({});
    const responses = await Promise.all([callback(answer, cookie), callback(answer, cookie)]);
    expect(responses.filter((response) => sessionOf(response) !== undefined)).toHaveLength(1);
    expectFailure(await callback(answer, cookie));
  });
});

describe('an answer that does not belong to this browser', () => {
  it('fails before Google is asked', async () => {
    const { answer, cookie } = await chooseAccount({});
    const other = await chooseAccount({});
    const asked = google.tokenRequests.length;
    expectFailure(await callback(answer));
    expectFailure(await callback(answer, other.cookie));
    expectFailure(await callback({ ...answer, state: 'changed' }, cookie));
    expectFailure(await callback({ ...answer, state: ['a', 'b'] }, cookie));
    expectFailure(await callback({ state: '' }, cookie));
    expectFailure(await callback({ state: answer.state, error: 'access_denied' }, cookie));
    for (const broken of ['', 'x', '%', '%7B%7D', 'null']) {
      expectFailure(await callback(answer, `google_auth_flow=${broken}`));
    }
    expect(google.tokenRequests).toHaveLength(asked);
  });

  it('fails when the identity was made for another sign-in', async () => {
    expectFailure(await signIn({ nonce: 'other' }));
  });
});

describe('the redirect', () => {
  it.each(['https://evil.example', '//evil.example', '/\\evil.example', '/\t/evil.example', `/${'a'.repeat(1000)}`])(
    'stays in the shop for %j',
    async (redirect) => {
      expect((await signIn({}, { locale: 'en', redirect })).headers.location).toBe('/en/');
    },
  );

  it('is checked again on return, because a cookie can be written by hand', async () => {
    const { answer, cookie } = await chooseAccount({}, { redirect: '/vi/cart' });
    const forged = cookie.replace(encodeURIComponent('/vi/cart'), encodeURIComponent('//evil.example'));
    expect(forged).not.toBe(cookie);
    expect((await callback(answer, forged)).headers.location).toBe('/vi/');
  });
});

it('writes only its own reason to the log', async () => {
  const warn = vi.spyOn(Logger.prototype, 'warn');
  const { answer, cookie } = await chooseAccount({ email_verified: false });
  expectFailure(await callback(answer, cookie));
  expect(warn.mock.calls).toEqual([['Signing in with Google failed: GOOGLE_IDENTITY_INVALID']]);
});

describe('providers', () => {
  const providers = (http: typeof testbed.http) => http().get('/api/v1/auth/providers');

  it('names Google when it is configured', async () => {
    const response = await providers(testbed.http);
    expect(response.body).toEqual({ google: true });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('without credentials there is no Google, and its routes lead back to the sign-in page', async () => {
    const off = await createIdentityTestbed();
    try {
      expect((await providers(off.http)).body).toEqual({ google: false });
      const started = await off.http().get('/api/auth/google?locale=en');
      expect(started.headers.location).toBe('/en/auth/signin?google=unavailable');
      expect(started.headers).toMatchObject({ 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
      expect(started.get('Set-Cookie')).toBeUndefined();
      const { answer, cookie } = await chooseAccount({});
      expectFailure(await off.http().get('/api/auth/google/callback').query(answer).set('Cookie', cookie));
    } finally {
      await off.app.close();
    }
  });
});
