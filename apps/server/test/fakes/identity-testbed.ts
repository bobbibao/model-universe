import { randomBytes } from 'node:crypto';
import type { ModuleMetadata } from '@nestjs/common';
import type { TestingModuleBuilder } from '@nestjs/testing';
import { hash } from 'bcryptjs';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import request from 'supertest';
import { ACCOUNT_MAILER } from '#modules/customers/identity/application/accounts/ports/account-mailer.interface.js';
import type { AccountRole, AccountScope } from '#modules/customers/identity/domain/accounts/account.entity.js';
import {
  createSessionToken,
  hashSessionToken,
  type SessionAudience,
} from '#modules/customers/identity/domain/sessions/session.policy.js';
import { startApi } from '../support/test-apps.js';
import { FakeAccountMailer } from './fake-account.mailer.js';

/** Of every account the testbed adds; made up at run time. */
export const PASSWORD = randomBytes(12).toString('base64url');

export interface IUserFacts {
  readonly email?: string;
  readonly role?: AccountRole;
  readonly scopes?: readonly AccountScope[];
}

export const cookieOf = (response: request.Response): string => response.get('Set-Cookie')?.[0]?.split(';')[0] ?? '';

/** The api on a real database with real sessions; emails go to a fake. */
export const createIdentityTestbed = async (
  imports: NonNullable<ModuleMetadata['imports']> = [],
  override: (builder: TestingModuleBuilder) => TestingModuleBuilder = (builder) => builder,
) => {
  const mailer = new FakeAccountMailer();
  const app = await startApi({
    hasRealSessions: true,
    imports,
    override: (builder) => override(builder.overrideProvider(ACCOUNT_MAILER).useValue(mailer)),
  });
  const sequelize = app.get(Sequelize);
  const passwordHash = await hash(PASSWORD, 4);
  const http = () => request(app.getHttpServer());

  let sequence = 0;
  /** Every caller has its own address, so that the limits of one test do not touch another. */
  const nextAddress = () => `203.0.113.${sequence++}`;
  const addUser = async ({ email = `u${sequence++}@example.com`, role = 'USER', scopes = [] }: IUserFacts = {}) => {
    const [row] = await sequelize.query<{ id: number }>(
      `INSERT INTO identity."user"
         (email, password_hash, first_name, last_name, role, commerce_scopes, created_at, updated_at)
       VALUES (:email, :passwordHash, 'Mới', 'Người', :role, :scopes, now(), now()) RETURNING id`,
      { type: QueryTypes.SELECT, replacements: { email, passwordHash, role, scopes: JSON.stringify(scopes) } },
    );
    return { id: row!.id, email };
  };
  const updateUser = (id: number, change: string) =>
    sequelize.query(`UPDATE identity."user" SET ${change} WHERE id = :id`, { replacements: { id } });

  const signIn = (email: string, password = PASSWORD, address = nextAddress()) =>
    http().post('/api/v1/auth/login').set('X-Forwarded-For', address).send({ email, password });

  /** A session without signing in, also one of the admin site. */
  const openSession = async (userId: number, audience: SessionAudience, expiresIn = '1 hour') => {
    const token = createSessionToken();
    await sequelize.query(
      `INSERT INTO identity.session (token_hash, audience, user_id, session_version, expires_at, created_at)
       SELECT :tokenHash, :audience, id, session_version, now() + CAST(:expiresIn AS interval), now()
       FROM identity."user" WHERE id = :userId`,
      { replacements: { tokenHash: hashSessionToken(token), audience, userId, expiresIn } },
    );
    return `${audience === 'admin' ? '__Host-mu_admin' : 'access_token'}=${token}`;
  };
  return { app, sequelize, mailer, http, nextAddress, addUser, updateUser, signIn, openSession };
};
