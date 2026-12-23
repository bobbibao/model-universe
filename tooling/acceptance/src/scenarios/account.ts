import { randomUUID } from 'node:crypto';
import { ADDRESS, RECIPIENT, SKU } from './fixtures.ts';
import { type IScenario } from './scenario.interface.ts';

const EMAIL = 'nguoi.moi@example.com';
const PASSWORD = `Mk1-${randomUUID()}`;

/** A new customer signs up with a mailed code, keeps an address book and a wishlist, and changes the password. */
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

    const productId = await shop.productId(SKU.deposit);
    await shop.post('newcomer', '/api/wishlist', { productId });
    await shop.post('newcomer', '/api/wishlist', { productId });
    await shop.post('newcomer', '/api/wishlist', { productId: 999_999_999 });
    const wished = (await shop.get('newcomer', '/api/wishlist')).number('0.id');
    await shop.send('stranger', 'DELETE', `/api/wishlist/${wished}`);
    await shop.send('newcomer', 'DELETE', `/api/wishlist/${wished}`);
    await shop.get('newcomer', '/api/wishlist');

    const review = { productId, rating: 5, title: 'Đẹp', content: 'Khớp chắc, sơn đều, giao đúng hẹn và đóng gói kỹ.' };
    await shop.post('newcomer', '/api/reviews', review);
    await shop.post('customer', '/api/reviews', { ...review, rating: 6 });
    await shop.post('customer', '/api/reviews', review);
    await shop.post('customer', '/api/reviews', review);
    await shop.get('guest', `/api/products/${productId}/reviews`);
    await shop.get('customer', '/api/reviews/mine');

    const message = {
      name: 'Người Mới',
      email: EMAIL,
      phone: RECIPIENT.phone,
      message: 'Shop có nhận đặt trước không?',
    };
    await shop.post('guest', '/api/contact', { ...message, email: 'x' });
    await shop.post('guest', '/api/contact', message);
    const inbox = await shop.get('admin', '/api/admin/contacts');
    await shop.put('admin', `/api/admin/contacts/${inbox.number('items.0.id')}/status`, { status: 'HANDLED' });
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
