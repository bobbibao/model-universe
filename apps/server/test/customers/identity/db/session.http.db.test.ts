import { Controller, Get, Module } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { SessionAudience } from '#modules/customers/identity/domain/session.policy.js';
import { IdentityFacade } from '#modules/customers/identity/index.js';
import { RequirePermission, SignedIn } from '#platform/auth/access.decorator.js';
import type { IActor } from '#platform/auth/actor.interface.js';
import { CurrentActor } from '#platform/auth/current-actor.decorator.js';
import { cookieOf, createIdentityTestbed, type IUserFacts, PASSWORD } from '#test/fakes/identity-testbed.js';

const OWNER_EMAIL = 'owner@example.com';

@Controller({ path: 'probe', version: '1' })
class ProbeController {
  @SignedIn()
  @Get('own')
  own(@CurrentActor() actor: IActor) {
    return actor;
  }

  @RequirePermission('orders:process')
  @Get('staff')
  staff(@CurrentActor() actor: IActor) {
    return actor;
  }

  @RequirePermission('refunds:manage')
  @Get('finance')
  finance(@CurrentActor() actor: IActor) {
    return actor;
  }
}

@Module({ controllers: [ProbeController] })
class ProbeModule {}

let testbed: Awaited<ReturnType<typeof createIdentityTestbed>>;
beforeAll(async () => {
  // Read by the configuration, in upper case as someone may type it.
  vi.stubEnv('ADMIN_EMAIL', OWNER_EMAIL.toUpperCase());
  testbed = await createIdentityTestbed([ProbeModule]);
});
afterAll(async () => {
  await testbed.app.close();
  vi.unstubAllEnvs();
});

const http = () => testbed.http();
const addUser = (facts?: IUserFacts) => testbed.addUser(facts);
const updateUser = (id: number, change: string) => testbed.updateUser(id, change);
const signIn = (email: string, password?: string, address?: string) => testbed.signIn(email, password, address);
const openSession = (userId: number, audience: SessionAudience, expiresIn?: string) =>
  testbed.openSession(userId, audience, expiresIn);
const probe = (route: string, ...cookies: string[]) =>
  http()
    .get(`/api/v1/probe/${route}`)
    .set(cookies.length > 0 ? { Cookie: cookies.join('; ') } : {});

describe('signing in', () => {
  it('sets a cookie scripts cannot read, answers without the password hash and stores no token', async () => {
    const { id, email } = await addUser();
    const response = await signIn(` ${email.toUpperCase()} `);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ user: { id, email, role: 'USER', commerceScopes: [], isActive: true } });
    expect(JSON.stringify(response.body)).not.toMatch(/password|sessionVersion|googleSubject/i);
    const cookie = response.get('Set-Cookie')?.[0] ?? '';
    expect(cookie).toMatch(/^access_token=[\w-]{43}; Path=\/; Expires=.*; HttpOnly; Secure; SameSite=Lax$/);
    expect(cookie).not.toContain('Domain');

    expect((await probe('own', cookieOf(response))).body).toEqual({ userId: id, role: 'USER' });
    const [stored] = await testbed.sequelize.query<{ token_hash: string }>(
      'SELECT token_hash FROM identity.session WHERE user_id = :id',
      { type: QueryTypes.SELECT, replacements: { id } },
    );
    expect(cookieOf(response)).not.toContain(stored!.token_hash);
  });

  it('answers an unknown address like a wrong password', async () => {
    const { email } = await addUser();
    const wrong = await signIn(email, 'sai');
    const unknown = await signIn('khong.co@example.com');
    expect(wrong.status).toBe(400);
    expect(wrong.body).toMatchObject({ code: 'invalid_request', reason: 'INVALID_CREDENTIALS' });
    expect(unknown.status).toBe(400);
    expect(unknown.body).toEqual(wrong.body);
    expect(unknown.get('Set-Cookie')).toBeUndefined();
  });

  it('tells the owner of a locked account, and only them, that it is locked', async () => {
    const { id, email } = await addUser();
    await updateUser(id, 'is_active = false');
    const right = await signIn(email);
    expect(right.status).toBe(403);
    expect(right.body).toMatchObject({ reason: 'ACCOUNT_LOCKED' });
    expect((await signIn(email, 'sai')).body).toMatchObject({ reason: 'INVALID_CREDENTIALS' });
  });
});

describe('too many failures', () => {
  it('closes one account for one address after five, also when they arrive at once', async () => {
    const { email } = await addUser();
    const statuses = await Promise.all(
      Array.from({ length: 12 }, async () => (await signIn(email, 'sai', '198.51.100.1')).status),
    );
    expect(statuses.toSorted()).toEqual([...Array<number>(5).fill(400), ...Array<number>(7).fill(429)]);

    const refused = await signIn(email, PASSWORD, '198.51.100.1');
    expect(refused.status).toBe(429);
    expect(refused.body).toMatchObject({ code: 'rate_limited', reason: 'TOO_MANY_SIGN_INS', retryable: true });
    const waitSeconds = Number(refused.headers['retry-after']);
    expect(waitSeconds).toBeGreaterThan(880);
    expect(waitSeconds).toBeLessThanOrEqual(900);
    // The person at another address, and other people at this one, still get in.
    expect((await signIn(email, PASSWORD, '198.51.100.2')).status).toBe(200);
    expect((await signIn((await addUser()).email, PASSWORD, '198.51.100.1')).status).toBe(200);
  });

  it('closes an address after twenty failures over many accounts', async () => {
    const { email } = await addUser();
    for (let index = 0; index < 20; index++) {
      expect((await signIn(`guess${index}@example.com`, 'sai', '198.51.100.3')).status).toBe(400);
    }
    expect((await signIn(email, PASSWORD, '198.51.100.3')).status).toBe(429);
    expect((await signIn(email, PASSWORD, '198.51.100.4')).status).toBe(200);
  });

  it('forgets the failures of an account once its owner signs in, and counts no success', async () => {
    const { email } = await addUser();
    for (let round = 0; round < 3; round++) {
      for (let failure = 0; failure < 4; failure++) await signIn(email, 'sai', '198.51.100.5');
      expect((await signIn(email, PASSWORD, '198.51.100.5')).status).toBe(200);
    }
    for (let index = 0; index < 25; index++) {
      expect((await signIn(email, PASSWORD, '198.51.100.6')).status).toBe(200);
    }
  });
});

describe('the current session', () => {
  const me = (cookie?: string) =>
    http()
      .get('/api/v1/auth/me')
      .set(cookie === undefined ? {} : { Cookie: cookie });

  it('names the customer, or nobody for a guest', async () => {
    const { email } = await addUser();
    const response = await me(cookieOf(await signIn(email)));
    expect(response.body).toMatchObject({ user: { email } });
    expect(response.headers['cache-control']).toBe('no-store');
    const guest = await me();
    expect(guest.body).toEqual({ user: null });
    expect(guest.get('Set-Cookie')).toBeUndefined();
  });

  it('does not erase a newer login when a check of an expired cookie arrives late', async () => {
    const response = await me('access_token=ended');
    expect(response.body).toEqual({ user: null });
    expect(response.status).toBe(200);
    expect(response.get('Set-Cookie')).toBeUndefined();
  });

  it('ends only the signed-out session, however often it is asked', async () => {
    const { email } = await addUser();
    const phone = cookieOf(await signIn(email));
    const laptop = cookieOf(await signIn(email));
    for (let time = 0; time < 2; time++) {
      const response = await http().post('/api/v1/auth/logout').set('Cookie', phone);
      expect(response.status).toBe(204);
      expect(response.get('Set-Cookie')?.[0]).toMatch(/^access_token=; Path=\/; Expires=Thu, 01 Jan 1970/);
    }
    expect((await http().post('/api/v1/auth/logout')).status).toBe(204);
    expect((await probe('own', phone)).status).toBe(401);
    expect((await probe('own', laptop)).status).toBe(200);
  });

  it('stops at once for a locked account and comes back when it is unlocked', async () => {
    const { id, email } = await addUser();
    const cookie = cookieOf(await signIn(email));
    await updateUser(id, 'is_active = false');
    expect((await probe('own', cookie)).status).toBe(401);
    await updateUser(id, 'is_active = true');
    expect((await probe('own', cookie)).status).toBe(200);
  });

  it('ends on every device when the session version rises', async () => {
    const { id, email } = await addUser();
    const cookies = [cookieOf(await signIn(email)), await openSession(id, 'shop')];
    await updateUser(id, 'session_version = session_version + 1');
    for (const cookie of cookies) expect((await probe('own', cookie)).status).toBe(401);
    expect((await probe('own', cookieOf(await signIn(email)))).status).toBe(200);
  });

  it('expires, and the hourly clean-up removes only what expired', async () => {
    const { id } = await addUser();
    const old = await openSession(id, 'shop', '-1 second');
    const live = await openSession(id, 'shop');
    expect((await probe('own', old)).status).toBe(401);
    await testbed.app.get(IdentityFacade).removeExpiredSessions();
    const rows = await testbed.sequelize.query('SELECT 1 FROM identity.session WHERE user_id = :id', {
      type: QueryTypes.SELECT,
      replacements: { id },
    });
    expect(rows).toHaveLength(1);
    expect((await probe('own', live)).status).toBe(200);
  });
});

describe('permissions', () => {
  it('come only from a session of the admin site', async () => {
    const admin = await addUser({ role: 'ADMIN' });
    const shopCookie = cookieOf(await signIn(admin.email));
    expect((await probe('own', shopCookie)).body).toEqual({ userId: admin.id, role: 'USER' });
    expect((await probe('staff', shopCookie)).status).toBe(403);
    // A token of the shop does not become one of the admin site under its cookie name.
    expect((await probe('staff', shopCookie.replace('access_token', '__Host-mu_admin'))).status).toBe(401);

    const adminCookie = await openSession(admin.id, 'admin');
    expect((await probe('staff', adminCookie)).body).toEqual({
      userId: admin.id,
      role: 'ADMIN',
      isOwner: false,
      scopes: [],
      hasStepUp: false,
    });
    expect((await probe('staff')).status).toBe(401);
  });

  it.each<[string, IUserFacts, number, number]>([
    ['a customer', {}, 401, 401],
    ['staff', { role: 'STAFF', scopes: ['finance'] }, 200, 403],
    ['an admin', { role: 'ADMIN' }, 200, 403],
    ['an admin with the finance scope', { role: 'ADMIN', scopes: ['finance'] }, 200, 200],
    ['the owner', { role: 'ADMIN', email: OWNER_EMAIL }, 200, 200],
  ])('%s', async (_, facts, daily, finance) => {
    const cookie = await openSession((await addUser(facts)).id, 'admin');
    expect((await probe('staff', cookie)).status).toBe(daily);
    expect((await probe('finance', cookie)).status).toBe(finance);
  });

  it('tell the owner from an admin with every scope, whatever the request claims', async () => {
    const scopes = ['finance', 'compliance'] as const;
    const [owner] = await testbed.sequelize.query<{ id: number }>(
      'SELECT id FROM identity."user" WHERE email = :email',
      {
        type: QueryTypes.SELECT,
        replacements: { email: OWNER_EMAIL },
      },
    );
    const asOwner = await probe('own', await openSession(owner!.id, 'admin'));
    expect(asOwner.body).toEqual({ userId: owner!.id, role: 'ADMIN', isOwner: true, scopes, hasStepUp: false });

    const { id } = await addUser({ role: 'ADMIN', scopes });
    const cookie = await openSession(id, 'admin');
    const asAdmin = await http().get('/api/v1/probe/own?isOwner=true').set({ Cookie: cookie, 'X-Is-Owner': 'true' });
    expect(asAdmin.body).toEqual({ userId: id, role: 'ADMIN', isOwner: false, scopes, hasStepUp: false });
    // In the shop the owner is a customer like anyone else.
    expect((await probe('own', await openSession(owner!.id, 'shop'))).body).toEqual({
      userId: owner!.id,
      role: 'USER',
    });
  });

  it('follow a change of the role at once', async () => {
    const { id } = await addUser({ role: 'ADMIN', scopes: ['finance'] });
    const cookie = await openSession(id, 'admin');
    expect((await probe('finance', cookie)).status).toBe(200);
    await updateUser(id, `role = 'STAFF'`);
    expect((await probe('finance', cookie)).status).toBe(403);
    await updateUser(id, `role = 'USER'`);
    expect((await probe('staff', cookie)).status).toBe(401);
  });
});
