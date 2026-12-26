import { expect, it, vi } from 'vitest';
import type { ICredentials } from '#modules/customers/identity/application/accounts/ports/account.repository.interface.js';
import { SignInCommand } from '#modules/customers/identity/application/sessions/commands/sign-in/sign-in.command.js';
import { SignInHandler } from '#modules/customers/identity/application/sessions/commands/sign-in/sign-in.handler.js';
import { PasswordGate } from '#modules/customers/identity/application/passwords/services/password.gate.js';
import { SessionOpener } from '#modules/customers/identity/application/sessions/services/session.opener.js';
import { Account } from '#modules/customers/identity/domain/accounts/account.entity.js';
import { hashSessionToken } from '#modules/customers/identity/domain/sessions/session.policy.js';

const account = Account.restore({
  id: 7,
  email: 'khach@example.com',
  firstName: 'Khách',
  lastName: 'Hàng',
  phone: null,
  address: null,
  gender: null,
  avatar: null,
  role: 'USER',
  commerceScopes: [],
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
});
const command = new SignInCommand(account.props.email, 'right', '203.0.113.9');

const setUp = (credentials: ICredentials | null = { account, passwordHash: 'hash', sessionVersion: 3 }) => {
  const accounts = {
    findCredentials: vi.fn(() => Promise.resolve(credentials)),
    findCredentialsById: vi.fn(),
    findCredentialsByGoogleSubject: vi.fn(),
    linkGoogleSubject: vi.fn(),
    add: vi.fn(),
    changePassword: vi.fn(),
    resetPassword: vi.fn(),
    hasAdmin: vi.fn(),
    lockById: vi.fn(),
    save: vi.fn(),
    endSessions: vi.fn(),
  };
  const sessions = {
    add: vi.fn(() => Promise.resolve()),
    find: vi.fn(),
    stepUp: vi.fn(),
    keepWhenOthersEnd: vi.fn(),
    remove: vi.fn(),
    removeExpired: vi.fn(),
  };
  const passwords = {
    hash: vi.fn(),
    verify: vi.fn((password: string, hash?: string) => Promise.resolve(hash === 'hash' && password === 'right')),
  };
  const limiter = {
    take: vi.fn(() => Promise.resolve<number | null>(null)),
    giveBack: vi.fn(() => Promise.resolve()),
    clear: vi.fn(() => Promise.resolve()),
  };
  return {
    accounts,
    sessions,
    passwords,
    limiter,
    handler: new SignInHandler(new PasswordGate(accounts, passwords, limiter), new SessionOpener(sessions)),
  };
};

it('opens a shop session for a week and stores only the hash of its token', async () => {
  const { handler, sessions, limiter } = setUp();
  const { sessionToken, expiresAt } = await handler.execute(command);
  expect(sessions.add).toHaveBeenCalledExactlyOnceWith({
    tokenHash: hashSessionToken(sessionToken),
    audience: 'shop',
    userId: 7,
    sessionVersion: 3,
    expiresAt,
  });
  expect(Math.round((expiresAt.getTime() - Date.now()) / 86_400_000)).toBe(7);
  expect(limiter.clear).toHaveBeenCalledOnce();
});

it('does not look at the password after too many failures', async () => {
  const { handler, limiter, accounts, passwords } = setUp();
  limiter.take.mockResolvedValue(840);
  await expect(handler.execute(command)).rejects.toMatchObject({
    code: 'rate_limited',
    reason: 'TOO_MANY_SIGN_INS',
    retryAfterSeconds: 840,
    isRetryable: true,
  });
  expect(accounts.findCredentials).not.toHaveBeenCalled();
  expect(passwords.verify).not.toHaveBeenCalled();
});

it('checks a password for an unknown address too, and keeps the failure', async () => {
  const { handler, passwords, limiter } = setUp(null);
  await expect(handler.execute(command)).rejects.toMatchObject({ reason: 'INVALID_CREDENTIALS' });
  expect(passwords.verify).toHaveBeenCalledOnce();
  expect(limiter.giveBack).not.toHaveBeenCalled();
});

it('does not count a fault of the server against the person', async () => {
  const { handler, sessions, limiter } = setUp();
  sessions.add.mockRejectedValue(new Error('database down'));
  await expect(handler.execute(command)).rejects.toThrow('database down');
  expect(limiter.giveBack).toHaveBeenCalledOnce();
  expect(limiter.clear).not.toHaveBeenCalled();
});
