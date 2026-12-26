import { randomUUID } from 'node:crypto';
import { ADDRESS, RECIPIENT } from './fixtures.ts';
import { type IScenario } from './scenario.interface.ts';

const EMAIL = 'nguoi.moi@example.com';
const PASSWORD = `Mk1-${randomUUID()}`;

/** A new customer signs up with a mailed code, keeps an address book and changes the password. */
export const account: IScenario = {
  name: '10-account',
  visitors: ['admin', 'customer', 'stranger'],
  run: async (shop) => {
    await shop.post('newcomer', '/api/auth/login', { email: EMAIL, password: PASSWORD });
    await shop.post('newcomer', '/api/auth/register/request-otp', { email: 'not an address' });
    await shop.post('newcomer', '/api/auth/register/request-otp', { email: EMAIL });
    await shop.post('newcomer', '/api/auth/register/request-otp', { email: EMAIL });
    await shop.post('newcomer', '/api/auth/register/verify-otp', { email: EMAIL, otp: 'abcdef' });
    const otp = /\b\d{6}\b/.exec(await shop.lastMailTo(EMAIL))?.[0];
    const verified = await shop.post('newcomer', '/api/auth/register/verify-otp', { email: EMAIL, otp });
    const person = {
      registrationToken: verified.text('registrationToken'),
      firstName: 'Mới',
      lastName: 'Người',
      gender: 'F',
      phone: RECIPIENT.phone,
      address: ADDRESS.street,
      password: PASSWORD,
      confirmPassword: PASSWORD,
    };
    await shop.post('newcomer', '/api/auth/register', { ...person, registrationToken: 'forged' });
    await shop.post('newcomer', '/api/auth/register', {
      ...person,
      password: '123',
      confirmPassword: '456',
      phone: '1',
    });
    await shop.post('newcomer', '/api/auth/register', person);
    await shop.post('newcomer', '/api/auth/login', { email: EMAIL, password: PASSWORD });
    await shop.get('newcomer', '/api/auth/me');
    await shop.put('newcomer', '/api/users/me', { firstName: 'Rất Mới', lastName: 'Người', phone: 'x', address: 'y' });
    await shop.put('newcomer', '/api/users/me', { ...person, firstName: 'Rất Mới' });

    const entry = { label: 'Nhà', shipping: RECIPIENT, delivery: ADDRESS, requestKey: 'acceptance-address' };
    const saved = await shop.post('newcomer', '/api/addresses', entry);
    await shop.post('newcomer', '/api/addresses', { ...entry, shipping: {} });
    await shop.post('stranger', `/api/addresses/${saved.number('id')}/remove`, { expectedVersion: 0 });
    await shop.get('newcomer', '/api/addresses');
    await shop.post('newcomer', `/api/addresses/${saved.number('id')}/remove`, {
      expectedVersion: saved.number('version'),
    });
    await shop.get('newcomer', '/api/addresses');

    await shop.post('guest', '/api/consent', { analytics: true, marketing: false });

    const change = { oldPassword: 'sai', newPassword: `${PASSWORD}2`, confirmPassword: `${PASSWORD}2` };
    await shop.post('newcomer', '/api/auth/change-password', change);
    await shop.post('newcomer', '/api/auth/change-password', { ...change, oldPassword: PASSWORD });
    await shop.post('guest', '/api/auth/forgot-password', { email: EMAIL, locale: 'vi' });
    await shop.post('guest', '/api/auth/forgot-password', { email: 'khong.co@example.com', locale: 'vi' });
    await shop.post('guest', '/api/auth/reset-password', {
      token: 'forged',
      password: PASSWORD,
      confirmPassword: PASSWORD,
    });

    const listed = await shop.quietly('admin', 'GET', `/api/admin/users?q=${EMAIL}&per_page=1`);
    const user = `/api/admin/users/${listed.number('items.0.id')}`;
    await shop.get('admin', `${user}/profile`);
    await shop.put('customer', `${user}/status`, { isActive: false });
    await shop.put('admin', `${user}/status`, { isActive: false });
    await shop.get('newcomer', '/api/auth/me');
    await shop.post('newcomer', '/api/auth/login', { email: EMAIL, password: `${PASSWORD}2` });
    await shop.post('customer', '/api/auth/logout');
    await shop.get('customer', '/api/orders');
  },
};
