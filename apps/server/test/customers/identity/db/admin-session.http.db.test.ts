import { randomBytes } from 'node:crypto';
import { Controller, Get, Module } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { generate } from 'otplib';
import { QueryTypes } from 'sequelize';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CreateFirstAdminCommand } from '#modules/customers/identity/application/accounts/commands/create-first-admin/create-first-admin.command.js';
import { SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { cookieOf, createIdentityTestbed, type IUserFacts, PASSWORD } from '#test/fakes/identity-testbed.js';

const OWNER = { email: 'owner@example.com', password: randomBytes(12).toString('base64url') };

@Controller({ path: 'probe', version: '1' })
class ProbeController {
  @SignedIn()
  @Get('own')
  own(@CurrentActor() actor: IActor) {
    return actor;
  }
}

@Module({ controllers: [ProbeController] })
class ProbeModule {}

let testbed: Awaited<ReturnType<typeof createIdentityTestbed>>;
beforeAll(async () => {
  vi.stubEnv('ADMIN_EMAIL', OWNER.email);
  vi.stubEnv('ADMIN_PASSWORD', OWNER.password);
  vi.stubEnv('SECOND_FACTOR_KEY', randomBytes(32).toString('base64'));
  testbed = await createIdentityTestbed([ProbeModule]);
});
afterAll(async () => {
  await testbed.app.close();
  vi.unstubAllEnvs();
});

const post = (route: string, body: object, { cookie = '', address = testbed.nextAddress() } = {}) =>
  testbed.http().post(`/api/v1/admin/auth/${route}`).set({ 'X-Forwarded-For': address, Cookie: cookie }).send(body);
const actorOf = (cookie: string) => testbed.http().get('/api/v1/probe/own').set('Cookie', cookie);
const secretOf = (body: unknown): string => {
  if (typeof body === 'object' && body && 'secret' in body && typeof body.secret === 'string') return body.secret;
  throw new Error('No secret in the answer.');
};
const recoveryCodesOf = (body: unknown): string[] =>
  typeof body === 'object' && body && 'recoveryCodes' in body && Array.isArray(body.recoveryCodes)
    ? body.recoveryCodes.map(String)
    : [];
/** The app's code now; an earlier test may have used it, so that is forgotten. */
const freshCode = async (userId: number, secret: string): Promise<string> => {
  await testbed.sequelize.query('UPDATE identity.second_factor SET last_time_step = 0 WHERE user_id = :userId', {
    replacements: { userId },
  });
  return generate({ secret });
};
const ownerId = async (): Promise<number> => {
  const [row] = await testbed.sequelize.query<{ id: number }>('SELECT id FROM identity."user" WHERE email = :email', {
    type: QueryTypes.SELECT,
    replacements: { email: OWNER.email },
  });
  return row!.id;
};
const addAdmin = async (facts: IUserFacts = { role: 'ADMIN' }) => {
  const { id, email } = await testbed.addUser(facts);
  const login = { email, password: PASSWORD };
  const secret = secretOf((await post('second-factor/setup', login)).body);
  const confirmed = await post('second-factor/confirm', { ...login, code: await generate({ secret }) });
  return { id, login, secret, recoveryCodes: recoveryCodesOf(confirmed.body), cookie: cookieOf(confirmed), confirmed };
};

describe('signing in at the admin site', () => {
  it('asks a new staff member to add an app, then signs in with its first code', async () => {
    const { email } = await testbed.addUser({ role: 'STAFF' });
    const login = { email, password: PASSWORD };
    const refused = await post('login', login);
    expect(refused.status).toBe(403);
    expect(refused.body).toMatchObject({ reason: 'SECOND_FACTOR_SETUP_REQUIRED' });
    expect(refused.get('Set-Cookie')).toBeUndefined();
    expect((await post('second-factor/confirm', { ...login, code: '123456' })).body).toMatchObject({
      reason: 'SECOND_FACTOR_SETUP_NOT_STARTED',
    });

    const setup = await post('second-factor/setup', login);
    expect(setup.headers['cache-control']).toBe('no-store');
    const secret = secretOf(setup.body);
    expect(setup.body).toMatchObject({ uri: expect.stringContaining(`secret=${secret}`) });
    expect((await post('second-factor/confirm', { ...login, code: 'abc' })).body).toMatchObject({
      reason: 'WRONG_SECOND_FACTOR',
    });
    const confirmed = await post('second-factor/confirm', { ...login, code: await generate({ secret }) });
    expect(confirmed.status).toBe(200);
    expect(new Set(recoveryCodesOf(confirmed.body)).size).toBe(10);
    expect(confirmed.get('Set-Cookie')?.[0]).toMatch(
      /^__Host-mu_admin=[\w-]{43}; Path=\/; Expires=.*; HttpOnly; Secure; SameSite=Strict$/,
    );
    expect((await actorOf(cookieOf(confirmed))).body).toMatchObject({ role: 'STAFF', hasStepUp: false });
  });

  it('needs the password and a code, and takes each code once', async () => {
    const { id, login, secret } = await addAdmin();
    expect((await post('login', login)).body).toMatchObject({ reason: 'SECOND_FACTOR_REQUIRED' });
    const code = await freshCode(id, secret);
    expect((await post('login', { ...login, password: 'sai', code })).body).toMatchObject({
      reason: 'INVALID_CREDENTIALS',
    });
    const responses = await Promise.all([post('login', { ...login, code }), post('login', { ...login, code })]);
    expect(responses.map(({ status }) => status).toSorted()).toEqual([200, 400]);
    expect(responses.find(({ status }) => status === 400)!.body).toMatchObject({ reason: 'WRONG_SECOND_FACTOR' });
  });

  it('takes a recovery code once, in any spelling', async () => {
    const { login, recoveryCodes } = await addAdmin();
    const code = recoveryCodes[0]!.toLowerCase().replaceAll('-', ' ');
    expect((await post('login', { ...login, code })).status).toBe(200);
    expect((await post('login', { ...login, code })).status).toBe(400);
    expect((await post('login', { ...login, code: recoveryCodes[1] })).status).toBe(200);
  });

  it('refuses a customer everywhere', async () => {
    const { email } = await testbed.addUser();
    for (const route of ['login', 'second-factor/setup', 'second-factor/confirm']) {
      const response = await post(route, { email, password: PASSWORD, code: '123456' });
      expect(response.status).toBe(403);
      expect(response.body).toMatchObject({ reason: 'BACK_OFFICE_ONLY' });
    }
  });

  it('stops wrong codes of one account from many addresses', async () => {
    const { id, login, secret } = await addAdmin();
    for (let index = 0; index < 10; index++) {
      expect((await post('login', { ...login, code: 'wrong' })).status).toBe(400);
    }
    const refused = await post('login', { ...login, code: await freshCode(id, secret) });
    expect(refused.status).toBe(429);
    expect(refused.body).toMatchObject({ reason: 'TOO_MANY_SECOND_FACTOR_CODES' });
  });

  it('does not count being asked for the code as a failure', async () => {
    const { id, login, secret } = await addAdmin();
    const address = testbed.nextAddress();
    for (let index = 0; index < 8; index++) {
      expect((await post('login', login, { address })).status).toBe(403);
    }
    expect((await post('login', { ...login, code: await freshCode(id, secret) }, { address })).status).toBe(200);
  });

  it('says who is signed in, and ends the session', async () => {
    const { id, cookie } = await addAdmin({ role: 'ADMIN' });
    const me = () => testbed.http().get('/api/v1/admin/auth/me').set('Cookie', cookie);
    expect((await me()).body).toMatchObject({ user: { id }, isOwner: false, scopes: ['finance', 'compliance'] });
    expect((await post('logout', {}, { cookie })).status).toBe(204);
    const after = await me();
    expect(after.body).toEqual({ user: null, isOwner: false, scopes: [] });
    expect(after.get('Set-Cookie')?.[0]).toMatch(/^__Host-mu_admin=; /);
  });
});

describe('the app', () => {
  it('is replaced only with a code of the current one, which works until then', async () => {
    const { id, login, secret, recoveryCodes } = await addAdmin();
    expect((await post('second-factor/setup', login)).body).toMatchObject({ reason: 'SECOND_FACTOR_REQUIRED' });
    const setup = await post('second-factor/setup', { ...login, code: await freshCode(id, secret) });
    const next = secretOf(setup.body);
    expect((await post('login', { ...login, code: await freshCode(id, secret) })).status).toBe(200);
    expect((await post('second-factor/confirm', { ...login, code: await generate({ secret: next }) })).status).toBe(
      200,
    );
    expect((await post('login', { ...login, code: await freshCode(id, secret) })).status).toBe(400);
    expect((await post('login', { ...login, code: recoveryCodes[0] })).status).toBe(400);
    expect((await post('login', { ...login, code: await freshCode(id, next) })).status).toBe(200);
  });

  it('is not readable in the database', async () => {
    const { id, secret, recoveryCodes } = await addAdmin();
    const rows = await testbed.sequelize.query('SELECT * FROM identity.second_factor WHERE user_id = :id', {
      type: QueryTypes.SELECT,
      replacements: { id },
    });
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(secret);
    expect(JSON.stringify(rows)).not.toContain(recoveryCodes[0]);
  });
});

describe('entering the password again', () => {
  it('counts for five minutes and for this session only', async () => {
    const { id, cookie, login } = await addAdmin();
    const other = await testbed.openSession(id, 'admin');
    expect((await post('step-up', { password: PASSWORD })).status).toBe(401);
    expect(
      (await post('step-up', { password: PASSWORD }, { cookie: await testbed.openSession(id, 'shop') })).status,
    ).toBe(401);
    expect((await post('step-up', { password: 'sai' }, { cookie })).status).toBe(400);
    expect((await actorOf(cookie)).body).toMatchObject({ hasStepUp: false });

    const response = await post('step-up', { password: login.password }, { cookie });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ validSeconds: 300 });
    expect((await actorOf(cookie)).body).toMatchObject({ hasStepUp: true });
    expect((await actorOf(other)).body).toMatchObject({ hasStepUp: false });

    await testbed.sequelize.query(
      `UPDATE identity.session SET step_up_at = step_up_at - interval '301 seconds' WHERE user_id = :id`,
      { replacements: { id } },
    );
    expect((await actorOf(cookie)).body).toMatchObject({ hasStepUp: false });
  });

  it('is no way to guess the password', async () => {
    const { cookie } = await addAdmin();
    const address = testbed.nextAddress();
    for (let index = 0; index < 5; index++) await post('step-up', { password: 'sai' }, { cookie, address });
    expect((await post('step-up', { password: PASSWORD }, { cookie, address })).status).toBe(429);
  });
});

describe('a lost phone', () => {
  const reset = (id: number, cookie = '') =>
    testbed.http().delete(`/api/v1/admin/users/${id}/second-factor`).set('Cookie', cookie);

  it('is removed by an admin after the password, and signs the person out', async () => {
    const lost = await addAdmin();
    expect((await reset(lost.id)).status).toBe(401);
    const staff = await testbed.addUser({ role: 'STAFF' });
    expect((await reset(lost.id, await testbed.openSession(staff.id, 'admin'))).status).toBe(403);
    const cookie = await testbed.openSession(await ownerId(), 'admin');
    expect((await reset(lost.id, cookie)).body).toMatchObject({ reason: 'STEP_UP_REQUIRED' });
    expect((await post('step-up', { password: OWNER.password }, { cookie })).status).toBe(200);
    expect((await reset(lost.id, cookie)).status).toBe(204);
    expect((await reset(lost.id, cookie)).status).toBe(204);
    const entries = await testbed.sequelize.query(
      `SELECT actor_user_id FROM audit.audit_event WHERE action = 'identity.reset_second_factor' AND entity_id = :id`,
      { type: QueryTypes.SELECT, replacements: { id: String(lost.id) } },
    );
    expect(entries).toEqual([{ actor_user_id: await ownerId() }]);
    expect((await actorOf(lost.cookie)).status).toBe(401);
    expect((await post('login', lost.login)).body).toMatchObject({ reason: 'SECOND_FACTOR_SETUP_REQUIRED' });
  });
});

it('never is removed from the owner by another admin', async () => {
  const { id } = await testbed.addUser({ role: 'ADMIN' });
  const cookie = await testbed.openSession(id, 'admin');
  await testbed.sequelize.query('UPDATE identity.session SET step_up_at = now() WHERE user_id = :id', {
    replacements: { id },
  });
  const refused = await testbed
    .http()
    .delete(`/api/v1/admin/users/${await ownerId()}/second-factor`)
    .set('Cookie', cookie);
  expect(refused.status).toBe(403);
  expect(refused.body).toMatchObject({ reason: 'OWNER_REQUIRED' });
});

describe('the first admin', () => {
  it('comes from the settings, once, and is the owner', async () => {
    const setup = await post('second-factor/setup', OWNER);
    expect(setup.status).toBe(200);
    const code = await generate({ secret: secretOf(setup.body) });
    const cookie = cookieOf(await post('second-factor/confirm', { ...OWNER, code }));
    const me = await testbed.http().get('/api/v1/admin/auth/me').set('Cookie', cookie);
    expect(me.body).toMatchObject({ user: { role: 'ADMIN' }, isOwner: true });

    await testbed.app.get(CommandBus).execute(new CreateFirstAdminCommand('second@example.com', PASSWORD));
    expect((await post('login', { email: 'second@example.com', password: PASSWORD })).body).toMatchObject({
      reason: 'INVALID_CREDENTIALS',
    });
  });
});
