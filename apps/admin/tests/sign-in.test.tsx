import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NOBODY, refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

afterEach(() => {
  vi.unstubAllGlobals();
});

const CREDENTIALS = { email: 'lan@shop.example', password: 'mat-khau-cua-lan' };

const enterPassword = async () => {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Email'), ` ${CREDENTIALS.email}`);
  await user.type(screen.getByLabelText('Mật khẩu'), CREDENTIALS.password);
  await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));
  return user;
};

describe('signing in at the admin site', () => {
  it('asks for the code of the app and goes back to the page that was opened', async () => {
    let isSignedIn = false;
    const calls = stubAdminApi({
      'GET me': () => ({ body: isSignedIn ? signedIn('ADMIN') : NOBODY }),
      'POST login': (body) => {
        if (!(body as { code?: string }).code) return refusal(403, 'SECOND_FACTOR_REQUIRED');
        isSignedIn = true;
        return { body: { user: signedIn('ADMIN').user } };
      },
    });
    const { address } = openAdmin('/orders/12?tab=payments');
    const user = await enterPassword();
    expect(address()).toBe('/login?next=%2Forders%2F12%3Ftab%3Dpayments');

    await user.type(await screen.findByLabelText('Mã xác thực'), '123456');
    await user.click(screen.getByRole('button', { name: 'Xác nhận' }));

    await waitFor(() => {
      expect(address()).toBe('/orders/12?tab=payments');
    });
    expect(calls.filter(({ call }) => call === 'POST login').map(({ body }) => body)).toEqual([
      CREDENTIALS,
      { ...CREDENTIALS, code: '123456' },
    ]);
  });

  it('adds an app at the first sign-in and shows the recovery codes once', async () => {
    let isSignedIn = false;
    stubAdminApi({
      'GET me': () => ({ body: isSignedIn ? signedIn('STAFF') : NOBODY }),
      'POST login': () => refusal(403, 'SECOND_FACTOR_SETUP_REQUIRED'),
      'POST second-factor/setup': () => ({ body: { secret: 'ABCD EFGH', uri: 'otpauth://totp/MU?secret=ABCDEFGH' } }),
      'POST second-factor/confirm': () => {
        isSignedIn = true;
        return { body: { user: signedIn('STAFF').user, recoveryCodes: ['ma-1', 'ma-2'] } };
      },
    });
    const { address } = openAdmin('/login');
    const user = await enterPassword();

    expect(await screen.findByText('ABCD EFGH')).toBeInTheDocument();
    expect(screen.getByTitle(/Mã QR/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Mã xác thực'), '654321');
    await user.click(screen.getByRole('button', { name: 'Xác nhận' }));

    const codes = within(await screen.findByRole('list', { name: 'Mã khôi phục' })).getAllByRole('listitem');
    expect(codes.map(({ textContent }) => textContent)).toEqual(['ma-1', 'ma-2']);
    await user.click(screen.getByRole('button', { name: /Tôi đã lưu/ }));
    await waitFor(() => {
      expect(address()).toBe('/orders');
    });
  });

  it.each([
    [refusal(400, 'INVALID_CREDENTIALS'), 'Email hoặc mật khẩu không đúng.'],
    [
      refusal(429, 'TOO_MANY_SIGN_INS', { 'Retry-After': '601' }),
      'Đăng nhập sai quá nhiều lần. Hãy thử lại sau 11 phút.',
    ],
    [{ status: 502, body: 'Bad gateway' }, 'Chưa thực hiện được. Vui lòng thử lại sau ít phút.'],
  ])('says why it did not work', async (answer, message) => {
    stubAdminApi({ 'GET me': () => ({ body: NOBODY }), 'POST login': () => answer });
    openAdmin('/login');
    await enterPassword();
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByRole('button', { name: 'Đăng nhập' })).toBeEnabled();
  });

  it.each(['//evil.example', String.raw`/\evil.example`, 'https://evil.example'])(
    'goes home instead of to %s',
    async (next) => {
      stubAdminApi({ 'GET me': () => ({ body: signedIn('ADMIN') }) });
      const { address } = openAdmin(`/login?next=${encodeURIComponent(next)}`);
      await waitFor(() => {
        expect(address()).toBe('/dashboard');
      });
    },
  );
});
