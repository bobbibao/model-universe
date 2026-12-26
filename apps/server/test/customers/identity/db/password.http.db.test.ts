import { QueryTypes } from 'sequelize';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { hashSessionToken } from '#modules/customers/identity/domain/sessions/session.policy.js';
import { cookieOf, createIdentityTestbed, PASSWORD } from '#test/fakes/identity-testbed.js';

const NEW_PASSWORD = 'mat-khau-moi';

let testbed: Awaited<ReturnType<typeof createIdentityTestbed>>;
beforeAll(async () => {
  testbed = await createIdentityTestbed();
});
afterAll(() => testbed.app.close());
beforeEach(() => {
  testbed.mailer.isDown = false;
});

const forgot = (email: string, locale?: string, address = testbed.nextAddress()) =>
  testbed.http().post('/api/v1/auth/forgot-password').set('X-Forwarded-For', address).send({ email, locale });
const reset = (token: string, password = NEW_PASSWORD, address = testbed.nextAddress()) =>
  testbed.http().post('/api/v1/auth/reset-password').set('X-Forwarded-For', address).send({ token, password });
const change = (body: object, cookie?: string, address = testbed.nextAddress()) =>
  testbed
    .http()
    .post('/api/v1/auth/change-password')
    .set({ 'X-Forwarded-For': address, ...(cookie !== undefined && { Cookie: cookie }) })
    .send(body);
const links = (email: string) => testbed.mailer.sent.filter((message) => message.email === email);
const storedLinks = (email: string) =>
  testbed.sequelize.query<{ otp_hash: string }>(
    'SELECT otp_hash FROM identity.email_verification WHERE email = :email',
    { type: QueryTypes.SELECT, replacements: { email } },
  );
const askForLink = async (email: string): Promise<string> => {
  await forgot(email);
  await vi.waitFor(() => {
    expect(links(email)).not.toHaveLength(0);
  });
  return testbed.mailer.lastSecret(email);
};

describe('a forgotten password', () => {
  it('sends one link in the language of the page, also when the requests arrive at once', async () => {
    const { email } = await testbed.addUser();
    const responses = await Promise.all([forgot(` ${email.toUpperCase()} `, 'en'), forgot(email, 'en')]);
    expect(responses.map(({ status }) => status)).toEqual([204, 204]);
    await vi.waitFor(() => {
      expect(links(email)).toHaveLength(1);
    });
    expect(links(email)[0]).toMatchObject({ locale: 'en' });
    const [stored] = await storedLinks(email);
    expect(stored!.otp_hash).not.toBe(testbed.mailer.lastSecret(email));
  });

  it('answers the same for an unknown or locked account and sends nothing', async () => {
    const { id, email } = await testbed.addUser();
    await testbed.updateUser(id, 'is_active = false');
    const known = await forgot((await testbed.addUser()).email);
    for (const address of [email, 'khong.co@example.com']) {
      const response = await forgot(address);
      expect([response.status, response.body]).toEqual([known.status, known.body]);
      expect(await storedLinks(address)).toEqual([]);
      expect(links(address)).toEqual([]);
    }
  });

  it('hides that the email did not leave and lets the person ask again at once', async () => {
    const { email } = await testbed.addUser();
    testbed.mailer.isDown = true;
    expect((await forgot(email)).status).toBe(204);
    await vi.waitFor(async () => {
      expect(await storedLinks(email)).toEqual([]);
    });
    testbed.mailer.isDown = false;
    await askForLink(email);
  });

  it('is limited to ten requests per address in fifteen minutes', async () => {
    const address = '198.51.100.20';
    for (let index = 0; index < 10; index++) {
      expect((await forgot(`ai${index}@example.com`, 'vi', address)).status).toBe(204);
    }
    const refused = await forgot('ai@example.com', 'vi', address);
    expect(refused.status).toBe(429);
    expect(refused.body).toMatchObject({ reason: 'TOO_MANY_REQUESTS', retryable: true });
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(880);
    // The other route counts for itself.
    expect((await reset('0'.repeat(64), NEW_PASSWORD, address)).status).toBe(400);
  });
});

describe('the link', () => {
  it('works once, sets the password and signs out everywhere', async () => {
    const { id, email } = await testbed.addUser();
    const old = [cookieOf(await testbed.signIn(email)), await testbed.openSession(id, 'shop')];
    const token = await askForLink(email);
    const responses = await Promise.all([reset(token), reset(token)]);
    expect(responses.map(({ status }) => status).toSorted()).toEqual([204, 400]);
    expect(responses.find(({ status }) => status === 400)!.body).toMatchObject({ reason: 'RESET_LINK_INVALID' });

    expect((await testbed.signIn(email)).status).toBe(400);
    expect((await testbed.signIn(email, NEW_PASSWORD)).status).toBe(200);
    for (const cookie of old) {
      const { body } = await testbed.http().get('/api/v1/auth/me').set('Cookie', cookie);
      expect(body).toEqual({ user: null });
    }
  });

  it('survives a password that is too short, but not fifteen minutes or a locked account', async () => {
    const { id, email } = await testbed.addUser();
    const token = await askForLink(email);
    expect((await reset(token, '12345')).status).toBe(400);
    await testbed.updateUser(id, 'is_active = false');
    expect((await reset(token)).body).toMatchObject({ reason: 'RESET_LINK_INVALID' });
    await testbed.updateUser(id, 'is_active = true');
    await testbed.sequelize.query(
      `UPDATE identity.email_verification SET expires_at = expires_at - interval '15 minutes' WHERE email = :email`,
      { replacements: { email } },
    );
    expect((await reset(token)).body).toMatchObject({ reason: 'RESET_LINK_INVALID' });
    expect((await testbed.signIn(email)).status).toBe(200);
  });
});

describe('changing the password', () => {
  it('needs a session and the old password, and keeps the sessions', async () => {
    const { email } = await testbed.addUser();
    const cookie = cookieOf(await testbed.signIn(email));
    const body = { oldPassword: PASSWORD, newPassword: NEW_PASSWORD };
    expect((await change(body)).status).toBe(401);
    const wrong = await change({ ...body, oldPassword: 'sai' }, cookie);
    expect(wrong.status).toBe(400);
    expect(wrong.body).toMatchObject({ reason: 'WRONG_PASSWORD' });
    expect((await change({ ...body, newPassword: '12345' }, cookie)).status).toBe(400);

    expect((await change(body, cookie)).status).toBe(204);
    expect((await testbed.http().get('/api/v1/auth/me').set('Cookie', cookie)).body).toMatchObject({ user: { email } });
    expect((await testbed.signIn(email)).status).toBe(400);
    expect((await testbed.signIn(email, NEW_PASSWORD)).status).toBe(200);
  });

  it('ends the sessions of every other browser, and brings none back', async () => {
    const { id, email } = await testbed.addUser();
    const [mine, stolen] = [cookieOf(await testbed.signIn(email)), cookieOf(await testbed.signIn(email))];
    const ended = await testbed.openSession(id, 'admin');
    await testbed.sequelize.query('UPDATE identity.session SET session_version = -1 WHERE token_hash = :hash', {
      replacements: { hash: hashSessionToken(ended.split('=')[1]!) },
    });
    const body = { oldPassword: PASSWORD, newPassword: NEW_PASSWORD };
    expect((await change(body, `${mine}; ${ended}`)).status).toBe(204);
    const whoIs = async (cookie: string) =>
      (await testbed.http().get('/api/v1/auth/me').set('Cookie', cookie)).body as object;
    expect(await whoIs(mine)).toMatchObject({ user: { email } });
    expect(await whoIs(stolen)).toEqual({ user: null });
    expect(
      await testbed.sequelize.query('SELECT session_version FROM identity.session WHERE token_hash = :hash', {
        type: QueryTypes.SELECT,
        replacements: { hash: hashSessionToken(ended.split('=')[1]!) },
      }),
    ).toEqual([{ session_version: -1 }]);
  });

  it('is no way to guess the password with a stolen session', async () => {
    const { email } = await testbed.addUser();
    const cookie = cookieOf(await testbed.signIn(email));
    const address = testbed.nextAddress();
    const guess = (oldPassword: string) => change({ oldPassword, newPassword: NEW_PASSWORD }, cookie, address);
    for (let index = 0; index < 5; index++) expect((await guess(`sai-${index}`)).status).toBe(400);
    const refused = await guess(PASSWORD);
    expect(refused.status).toBe(429);
    expect(refused.body).toMatchObject({ reason: 'TOO_MANY_SIGN_INS' });
    expect((await testbed.signIn(email)).status).toBe(200);
  });
});
