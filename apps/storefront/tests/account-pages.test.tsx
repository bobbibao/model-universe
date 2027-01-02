import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastHost } from '@/components/feedback/toast';
import AddressBookPage from '@/app/[locale]/account/addresses/page';
import ForgotPasswordPage from '@/app/[locale]/auth/forgot-password/page';
import ResetPasswordPage from '@/app/[locale]/auth/reset-password/page';
import SignInPage from '@/app/[locale]/auth/signin/page';
import SignUpPage from '@/app/[locale]/auth/signup/page';
import UserProfilePage from '@/app/[locale]/user-profile/page';
import { SessionProvider } from '@/features/session/components/session-provider';
import { safeReturnPath, withoutLocale } from '@/features/session/utils/return-path';
import { writeAccountDraft } from '@/lib/utils/account-draft';
import { renderPage } from './render-page';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
const location = vi.hoisted(() => ({ pathname: '/user-profile' }));

vi.mock('@/i18n/navigation', () => ({
  useRouter: () => router,
  usePathname: () => location.pathname,
  Link: ({
    href,
    children,
    ...rest
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { readonly href: string; readonly children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const ME = 'GET /api/v1/auth/me';
const GUEST = { [ME]: { body: { user: null } } };
const SIGNED_IN = { [ME]: { body: { user: ACCOUNT } } };
const NO_GOOGLE = { 'GET /api/v1/auth/providers': { body: { google: false } } };

const MEMBERSHIP = {
  active: true,
  balances: {
    available: 120,
    debt: 0,
    lifetime: 400,
    used: 30,
    tier: { name: 'BRONZE', points: 250 },
    nextTier: { name: 'SILVER', points: 1000 },
  },
};

const HOME = {
  id: 3,
  label: 'Nhà',
  version: 2,
  shipping: {
    recipientName: 'An Nguyễn',
    phone: '0900000001',
    address: '1 Đường Thử',
    ward: 'Phường Bến Nghé',
    district: null,
    city: 'Thành phố Hồ Chí Minh',
    note: null,
  },
  delivery: {
    provinceCode: 'P29',
    provinceName: 'Thành phố Hồ Chí Minh',
    districtCode: '',
    districtName: '',
    communeCode: 'P29C0101',
    communeName: 'Phường Bến Nghé',
    street: '1 Đường Thử',
    latitude: null,
    longitude: null,
  },
};

/** What the picker of the areas asks for. */
const AREAS = {
  'GET /api/v1/shipping/config': { body: { hasAreas: true, codLimitVnd: 0, mapStyleUrl: null } },
  'GET /api/v1/shipping/provinces': { body: [{ code: 'P29', name: 'Thành phố Hồ Chí Minh' }] },
  'GET /api/v1/shipping/communes': { body: [{ code: 'P29C0101', name: 'Phường Bến Nghé' }] },
  'GET /api/v1/shipping/address-suggestions': { body: [] },
};

const localeOf = (locale: 'vi' | 'en') => ({ params: Promise.resolve({ locale }) });
const show = (page: ReactNode, locale: 'vi' | 'en' = 'vi') =>
  renderPage(
    <SessionProvider>
      {page}
      <ToastHost closeLabel="Đóng" />
    </SessionProvider>,
    locale,
  );
const showSignIn = async (search: Record<string, string> = {}) =>
  show(await SignInPage({ ...localeOf('vi'), searchParams: Promise.resolve(search) }));

const type = (label: string | RegExp, value: string): void => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};
const press = (name: string): void => {
  fireEvent.click(screen.getByRole('button', { name }));
};
/** The button is off for a moment after the step or an answer appears, until the sending before it has ended. */
const pressOnceReady = async (name: string): Promise<void> => {
  await waitFor(() => {
    expect(screen.getByRole('button', { name })).toBeEnabled();
  });
  press(name);
};

beforeEach(() => {
  router.push.mockReset();
  router.replace.mockReset();
  location.pathname = '/user-profile';
});
afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('the way back after signing in', () => {
  it.each([
    ['/user-profile', '/user-profile'],
    ['/vi/cua-hang?q=rx', '/vi/cua-hang?q=rx'],
    ['https://evil.example', undefined],
    ['//evil.example', undefined],
    ['/\\evil.example', undefined],
    ['/\t/evil.example', undefined],
    ['user-profile', undefined],
    [undefined, undefined],
  ])('%s leads to %s', (path, expected) => {
    expect(safeReturnPath(path)).toBe(expected);
  });

  it('leaves the language to the links of the app', () => {
    expect(withoutLocale('/vi/cua-hang?q=rx')).toBe('/cua-hang?q=rx');
    expect(withoutLocale('/en')).toBe('/');
    expect(withoutLocale('/vietnam')).toBe('/vietnam');
  });
});

describe('sign-in page', () => {
  it('signs in and goes back to the page the visitor came from', async () => {
    const api = fakeVisitorApi({ ...GUEST, ...NO_GOOGLE, 'POST /api/v1/auth/login': { body: { user: ACCOUNT } } });
    await showSignIn({ redirect: '/vi/account/addresses' });

    type(/^Email/, ' khach@shop.example ');
    type(/^Mật khẩu/, 'made-up-password');
    press('Đăng nhập');

    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith('/account/addresses');
    });
    expect(api.callsOf('POST /api/v1/auth/login')).toEqual([
      { email: 'khach@shop.example', password: 'made-up-password' },
    ]);
    expect(screen.queryByRole('link', { name: 'Tiếp tục với Google' })).not.toBeInTheDocument();
  });

  it('sends whoever is signed in already on to where they were going', async () => {
    fakeVisitorApi({ ...SIGNED_IN, ...NO_GOOGLE });
    await showSignIn({ redirect: '/vi/account/addresses' });
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith('/account/addresses');
    });
    expect(router.push).not.toHaveBeenCalled();
  });

  it('says in Vietnamese why the server refuses, and for how long', async () => {
    fakeVisitorApi({
      ...GUEST,
      ...NO_GOOGLE,
      'POST /api/v1/auth/login': refusal(429, 'TOO_MANY_SIGN_INS', { 'Retry-After': '840' }),
    });
    await showSignIn();
    type(/^Email/, 'khach@shop.example');
    type(/^Mật khẩu/, 'wrong-password');
    press('Đăng nhập');

    expect(
      await screen.findByText('Bạn đã đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 14 phút.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('Chưa thể đăng nhập. Vui lòng kiểm tra thông tin và thử lại.')).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('asks for a valid email before it calls the server', async () => {
    const api = fakeVisitorApi({ ...GUEST, ...NO_GOOGLE });
    await showSignIn({ google: 'failed' });
    expect(screen.getByRole('alert')).toHaveTextContent('Chưa thể đăng nhập Google.');

    type(/^Email/, 'khach');
    press('Đăng nhập');
    expect(await screen.findByText('Vui lòng nhập email hợp lệ.')).toBeInTheDocument();
    expect(screen.getByText('Mật khẩu phải có ít nhất 6 ký tự.')).toBeInTheDocument();
    expect(api.callsOf('POST /api/v1/auth/login')).toEqual([]);
  });

  it('offers Google when the shop has it, with the way back', async () => {
    fakeVisitorApi({ ...GUEST, 'GET /api/v1/auth/providers': { body: { google: true } } });
    await showSignIn({ redirect: '/user-profile' });
    expect(await screen.findByRole('link', { name: 'Tiếp tục với Google' })).toHaveAttribute(
      'href',
      '/api/auth/google?locale=vi&redirect=%2Fvi%2Fuser-profile',
    );
  });
});

describe('sign-up page', () => {
  it('confirms the email address, then creates the account', async () => {
    let isCodeValid = false;
    const api = fakeVisitorApi({
      ...GUEST,
      'POST /api/v1/auth/register/request-otp': {},
      'POST /api/v1/auth/register/verify-otp': (body) =>
        (body as { otp: string }).otp === '123456'
          ? { body: { registrationToken: 'made-up-token' } }
          : refusal(400, 'WRONG_CODE'),
      'GET /api/v1/promotions/referral': () => ({ body: { isValid: isCodeValid } }),
      'POST /api/v1/auth/register': { status: 201, body: { user: ACCOUNT } },
    });
    show(await SignUpPage({ ...localeOf('vi'), searchParams: Promise.resolve({ ref: 'HAKX7B' }) }));

    type(/^Email/, 'khach@shop.example');
    press('Gửi mã OTP');
    expect(await screen.findByText('khach@shop.example')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Gửi lại mã sau \d+s/ })).toBeDisabled();

    type(/^Mã OTP/, '000000');
    await pressOnceReady('Xác thực');
    expect(await screen.findByText('Mã OTP không chính xác.')).toBeInTheDocument();
    type(/^Mã OTP/, '123456');
    await pressOnceReady('Xác thực');

    expect(await screen.findByLabelText('Họ')).toBeInTheDocument();
    press('Hoàn tất đăng ký');
    expect(await screen.findByText('Vui lòng chọn giới tính.')).toBeInTheDocument();

    // The code of the link is filled in; a wrong one is put right before the account exists.
    expect(screen.getByLabelText(/^Mã giới thiệu/)).toHaveValue('HAKX7B');
    type(/^Tên/, 'An');
    type(/^Họ/, 'Nguyễn');
    type(/^Giới tính/, 'F');
    type(/^Ngày sinh/, '1998-05-20');
    type(/^Số điện thoại/, '0900000001');
    type(/^Địa chỉ/, '1 Đường Thử');
    type(/^Mật khẩu/, 'made-up-password');
    type(/^Nhập lại mật khẩu/, 'made-up-password');
    press('Hoàn tất đăng ký');
    expect(await screen.findByText(/^Không có mã giới thiệu này/)).toBeInTheDocument();
    expect(api.callsOf('POST /api/v1/auth/register')).toEqual([]);
    isCodeValid = true;
    type(/^Mã giới thiệu/, 'GOOD22');
    press('Hoàn tất đăng ký');
    await waitFor(() => {
      expect(api.callsOf('POST /api/v1/auth/register')).toMatchObject([
        { birthDate: '1998-05-20', referralCode: 'GOOD22', gender: 'F' },
      ]);
    });
  });

  it('drops an oversized referral link, rejects oversized typed codes, and allows sign-up when the referral check loses connection', async () => {
    const baseApi = {
      ...GUEST,
      'POST /api/v1/auth/register/request-otp': {},
      'POST /api/v1/auth/register/verify-otp': { body: { registrationToken: 'made-up-token' } },
      'POST /api/v1/auth/register': { status: 201, body: { user: ACCOUNT } },
    };
    const reachProfile = async (ref: string) => {
      show(await SignUpPage({ ...localeOf('vi'), searchParams: Promise.resolve({ ref }) }));
      type(/^Email/, 'khach@shop.example');
      press('Gửi mã OTP');
      await screen.findByLabelText(/^Mã OTP/);
      type(/^Mã OTP/, '123456');
      await pressOnceReady('Xác thực');
      await screen.findByLabelText('Họ');
    };
    const fillRequiredProfile = (): void => {
      type(/^Tên/, 'An');
      type(/^Họ/, 'Nguyễn');
      type(/^Giới tính/, 'F');
      type(/^Số điện thoại/, '0900000001');
      type(/^Địa chỉ/, '1 Đường Thử');
      type(/^Mật khẩu/, 'made-up-password');
      type(/^Nhập lại mật khẩu/, 'made-up-password');
    };

    const oversizedApi = fakeVisitorApi({
      ...baseApi,
      'GET /api/v1/promotions/referral': refusal(400, 'BAD_REQUEST'),
    });
    await reachProfile('A'.repeat(33));
    expect(screen.getByLabelText(/^Mã giới thiệu/)).toHaveValue('');
    fillRequiredProfile();

    type(/^Mã giới thiệu/, 'B'.repeat(33));
    press('Hoàn tất đăng ký');
    expect(await screen.findByText(/^Không có mã giới thiệu này/)).toBeInTheDocument();
    expect(oversizedApi.callsOf('GET /api/v1/promotions/referral')).toEqual([]);
    expect(oversizedApi.callsOf('POST /api/v1/auth/register')).toEqual([]);

    type(/^Mã giới thiệu/, '');
    press('Hoàn tất đăng ký');
    await waitFor(() => {
      expect(oversizedApi.callsOf('POST /api/v1/auth/register')).toHaveLength(1);
    });
    expect(oversizedApi.callsOf('POST /api/v1/auth/register')[0]).not.toHaveProperty('referralCode');

    cleanup();
    const offlineApi = fakeVisitorApi({
      ...baseApi,
      'GET /api/v1/promotions/referral': () => {
        throw new TypeError('Failed to fetch');
      },
    });
    await reachProfile('HAKX7B');
    fillRequiredProfile();
    press('Hoàn tất đăng ký');
    await waitFor(() => {
      expect(offlineApi.callsOf('POST /api/v1/auth/register')).toMatchObject([{ referralCode: 'HAKX7B' }]);
    });
  });

  it('validates the birth date range in Vietnam time in Vietnamese and English without calling the server', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      // 01:00 on 2026-12-31 in Vietnam (still 2026-12-30 in UTC).
      vi.setSystemTime(new Date('2026-12-30T18:00:00.000Z'));
      const api = fakeVisitorApi({
        ...GUEST,
        'POST /api/v1/auth/register/request-otp': {},
        'POST /api/v1/auth/register/verify-otp': { body: { registrationToken: 'made-up-token' } },
        'POST /api/v1/auth/register': { status: 201, body: { user: ACCOUNT } },
      });

      show(await SignUpPage({ ...localeOf('vi'), searchParams: Promise.resolve({}) }));
      type(/^Email/, 'khach@shop.example');
      press('Gửi mã OTP');
      await screen.findByLabelText(/^Mã OTP/);
      type(/^Mã OTP/, '123456');
      await pressOnceReady('Xác thực');
      await screen.findByLabelText('Họ');
      type(/^Tên/, 'An');
      type(/^Họ/, 'Nguyễn');
      type(/^Giới tính/, 'F');
      type(/^Số điện thoại/, '0900000001');
      type(/^Địa chỉ/, '1 Đường Thử');
      type(/^Mật khẩu/, 'made-up-password');
      type(/^Nhập lại mật khẩu/, 'made-up-password');

      type(/^Ngày sinh/, '1899-12-31');
      press('Hoàn tất đăng ký');
      expect(
        await screen.findByText('Ngày sinh không hợp lệ. Vui lòng chọn ngày từ 01/01/1900 đến hôm nay.'),
      ).toBeInTheDocument();
      expect(screen.getByLabelText(/^Ngày sinh/)).toHaveAttribute('aria-invalid', 'true');
      expect(api.callsOf('POST /api/v1/auth/register')).toEqual([]);

      type(/^Ngày sinh/, '2027-01-01');
      press('Hoàn tất đăng ký');
      expect(
        await screen.findByText('Ngày sinh không hợp lệ. Vui lòng chọn ngày từ 01/01/1900 đến hôm nay.'),
      ).toBeInTheDocument();
      expect(api.callsOf('POST /api/v1/auth/register')).toEqual([]);

      // Today in Vietnam (2026-12-31) is accepted.
      type(/^Ngày sinh/, '2026-12-31');
      press('Hoàn tất đăng ký');
      await waitFor(() => {
        expect(api.callsOf('POST /api/v1/auth/register')).toMatchObject([{ birthDate: '2026-12-31' }]);
      });

      cleanup();
      const enApi = fakeVisitorApi({
        ...GUEST,
        'POST /api/v1/auth/register/request-otp': {},
        'POST /api/v1/auth/register/verify-otp': { body: { registrationToken: 'made-up-token' } },
        'POST /api/v1/auth/register': { status: 201, body: { user: ACCOUNT } },
      });
      show(await SignUpPage({ ...localeOf('en'), searchParams: Promise.resolve({}) }), 'en');
      type(/^Email/, 'khach@shop.example');
      press('Send code');
      await screen.findByLabelText(/^Verification code/);
      type(/^Verification code/, '123456');
      await pressOnceReady('Verify');
      await screen.findByLabelText('Last name');
      type(/^First name/, 'An');
      type(/^Last name/, 'Nguyen');
      type(/^Gender/, 'F');
      type(/^Phone number/, '0900000001');
      type(/^Address/, '1 Test Street');
      type(/^Password/, 'made-up-password');
      type(/^Repeat password/, 'made-up-password');
      type(/^Date of birth/, '2027-01-01');
      press('Create account');
      expect(await screen.findByText('Enter a valid date of birth from 1900-01-01 to today.')).toBeInTheDocument();
      expect(enApi.callsOf('POST /api/v1/auth/register')).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('sign-up page after it was loaded again', () => {
  it('takes the code of the mail that was sent a moment ago', async () => {
    fakeVisitorApi({
      ...GUEST,
      'POST /api/v1/auth/register/request-otp': refusal(429, 'CODE_JUST_SENT', { 'Retry-After': '40' }),
    });
    show(await SignUpPage({ ...localeOf('vi'), searchParams: Promise.resolve({ ref: 'HAKX7B' }) }));
    type(/^Email/, 'khach@shop.example');
    press('Gửi mã OTP');
    expect(await screen.findByLabelText(/^Mã OTP/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('forgotten password', () => {
  it('asks for the link in the language of the page and then waits', async () => {
    const api = fakeVisitorApi({ ...GUEST, 'POST /api/v1/auth/forgot-password': {} });
    show(
      await ForgotPasswordPage({
        ...localeOf('en'),
        searchParams: Promise.resolve({ email: 'khach@shop.example' }),
      }),
      'en',
    );
    press('Send reset link');
    expect(await screen.findByText('Check your inbox')).toBeInTheDocument();
    expect(api.callsOf('POST /api/v1/auth/forgot-password')).toEqual([{ email: 'khach@shop.example', locale: 'en' }]);
    expect(await screen.findByRole('button', { name: /Resend in \d+s/ })).toBeDisabled();
  });

  it('takes the token out of the address and sets the new password', async () => {
    const token = 'a1'.repeat(32);
    window.history.replaceState(null, '', `/vi/auth/reset-password#token=${token}`);
    const api = fakeVisitorApi({ ...GUEST, 'POST /api/v1/auth/reset-password': {} });
    show(await ResetPasswordPage(localeOf('vi')));
    expect(window.location.hash).toBe('');

    type(/^Mật khẩu mới/, 'made-up-password-2');
    type(/^Nhập lại mật khẩu mới/, 'made-up-password-3');
    press('Lưu mật khẩu mới');
    expect(await screen.findByText('Mật khẩu nhập lại không khớp.')).toBeInTheDocument();

    type(/^Nhập lại mật khẩu mới/, 'made-up-password-2');
    press('Lưu mật khẩu mới');
    expect(await screen.findByText('Đã đặt lại mật khẩu')).toBeInTheDocument();
    expect(api.callsOf('POST /api/v1/auth/reset-password')).toEqual([{ token, password: 'made-up-password-2' }]);
  });

  it('offers a new link when the address has no token', async () => {
    fakeVisitorApi(GUEST);
    show(await ResetPasswordPage(localeOf('vi')));
    expect(await screen.findByRole('alert')).toHaveTextContent('Liên kết không hợp lệ.');
    expect(screen.getByRole('link', { name: 'Yêu cầu liên kết mới' })).toHaveAttribute('href', '/auth/forgot-password');
  });
});

describe('account page', () => {
  const showAccount = async (section?: string) =>
    show(await UserProfilePage({ ...localeOf('vi'), searchParams: Promise.resolve({ section }) }));

  it('asks a guest to sign in and brings them back', async () => {
    fakeVisitorApi(GUEST);
    await showAccount();
    expect(await screen.findByRole('link', { name: 'Đăng nhập' })).toHaveAttribute(
      'href',
      '/auth/signin?redirect=/user-profile',
    );
    expect(screen.queryByText('Thông tin cá nhân')).not.toBeInTheDocument();
  });

  it('keeps the requested section in the sign-in redirect for a guest', async () => {
    fakeVisitorApi(GUEST);
    await showAccount('orders');
    expect(await screen.findByRole('link', { name: 'Đăng nhập' })).toHaveAttribute(
      'href',
      '/auth/signin?redirect=%2Fuser-profile%3Fsection%3Dorders',
    );
  });

  it('shows a retry alert instead of guest sign-in when the session check fails', async () => {
    let shouldFail = true;
    fakeVisitorApi({
      [ME]: () => (shouldFail ? { status: 500 } : { body: { user: ACCOUNT } }),
      'GET /api/v1/loyalty': { body: MEMBERSHIP },
    });
    await showAccount();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Chưa tải được tài khoản.');
    shouldFail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Đồng')).toBeInTheDocument();
  });

  it('shows the details and the points of the server, and sends only what changed', async () => {
    const api = fakeVisitorApi({
      ...SIGNED_IN,
      'GET /api/v1/loyalty': { body: MEMBERSHIP },
      'PUT /api/v1/users/me': (body) => ({ body: { user: { ...ACCOUNT, ...(body as object) } } }),
    });
    await showAccount('overview');
    expect(await screen.findByText('Đồng')).toBeInTheDocument();
    expect(screen.getByText(/600/)).toBeInTheDocument();

    await showAccount('account');
    fireEvent.click(await screen.findByRole('button', { name: 'Cập nhật Số điện thoại' }));
    type(/^Số điện thoại/, '0911 222 333');
    press('Cập nhật');
    expect(await screen.findByText('0911 222 333')).toBeInTheDocument();
    expect(api.callsOf('PUT /api/v1/users/me')).toEqual([{ phone: '0911 222 333' }]);
  });

  it('rejects out-of-range birth dates in the profile modal in Vietnamese and English without sending to the server', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2026-12-30T18:00:00.000Z'));
      const api = fakeVisitorApi({
        ...SIGNED_IN,
        'GET /api/v1/loyalty': { body: MEMBERSHIP },
        'PUT /api/v1/users/me': (body) => ({ body: { user: { ...ACCOUNT, ...(body as object) } } }),
      });

      await showAccount('account');
      fireEvent.click(await screen.findByRole('button', { name: 'Cập nhật Ngày sinh' }));
      const dialog = screen.getByRole('dialog', { name: 'Cập nhật Ngày sinh' });
      const input = within(dialog).getByLabelText('Ngày sinh');
      expect(input).toHaveAttribute('max', '2026-12-31');

      fireEvent.change(input, { target: { value: '1899-05-20' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cập nhật' }));
      expect(
        await within(dialog).findByText('Ngày sinh không hợp lệ. Vui lòng chọn ngày từ 01/01/1900 đến hôm nay.'),
      ).toBeInTheDocument();
      expect(input).toHaveAttribute('aria-invalid', 'true');
      expect(api.callsOf('PUT /api/v1/users/me')).toEqual([]);

      fireEvent.change(input, { target: { value: '2027-01-01' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cập nhật' }));
      expect(api.callsOf('PUT /api/v1/users/me')).toEqual([]);

      fireEvent.change(input, { target: { value: '2026-12-31' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cập nhật' }));
      await waitFor(() => {
        expect(api.callsOf('PUT /api/v1/users/me')).toEqual([{ birthDate: '2026-12-31' }]);
      });

      cleanup();
      const enApi = fakeVisitorApi({
        ...SIGNED_IN,
        'GET /api/v1/loyalty': { body: MEMBERSHIP },
        'PUT /api/v1/users/me': (body) => ({ body: { user: { ...ACCOUNT, ...(body as object) } } }),
      });
      show(await UserProfilePage({ ...localeOf('en'), searchParams: Promise.resolve({ section: 'account' }) }), 'en');
      fireEvent.click(await screen.findByRole('button', { name: 'Update Date of birth' }));
      const enDialog = screen.getByRole('dialog', { name: 'Update Date of birth' });
      fireEvent.change(within(enDialog).getByLabelText('Date of birth'), { target: { value: '2027-01-01' } });
      fireEvent.click(within(enDialog).getByRole('button', { name: 'Update' }));
      expect(
        await within(enDialog).findByText('Enter a valid date of birth from 1900-01-01 to today.'),
      ).toBeInTheDocument();
      expect(enApi.callsOf('PUT /api/v1/users/me')).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the password form open when the current password is wrong', async () => {
    fakeVisitorApi({
      ...SIGNED_IN,
      'GET /api/v1/loyalty': { body: MEMBERSHIP },
      'POST /api/v1/auth/change-password': refusal(400, 'WRONG_PASSWORD'),
    });
    await showAccount('account');
    fireEvent.click(await screen.findByRole('button', { name: 'Đổi mật khẩu' }));
    const dialog = screen.getByRole('dialog', { name: 'Đổi mật khẩu' });
    expect(within(dialog).getByRole('button', { name: 'Hủy' }).className).toContain('min-h-11');
    expect(within(dialog).getByRole('button', { name: 'Cập nhật' }).className).toContain('min-h-11');
    type(/^Mật khẩu hiện tại/, 'wrong-password');
    type(/^Mật khẩu mới/, 'made-up-password-2');
    type(/^Nhập lại mật khẩu mới/, 'made-up-password-2');
    press('Cập nhật');
    expect(await screen.findByText('Mật khẩu cũ không chính xác.')).toBeInTheDocument();
  });

  it('asks to sign in again when the session ended elsewhere', async () => {
    fakeVisitorApi({
      ...SIGNED_IN,
      'GET /api/v1/loyalty': { status: 401, body: { error: 'No.', code: 'unauthorized' } },
    });
    await showAccount();
    expect(await screen.findByRole('link', { name: 'Đăng nhập' })).toBeInTheDocument();
  });

  it('signs out and removes saved drafts for that account', async () => {
    writeAccountDraft(ACCOUNT.id, 'address-book', { addressId: null, label: 'Nhà' });
    writeAccountDraft(99, 'address-book', { addressId: null, label: 'Other' });
    const api = fakeVisitorApi({
      ...SIGNED_IN,
      'GET /api/v1/loyalty': { body: MEMBERSHIP },
      'POST /api/v1/auth/logout': {},
    });
    await showAccount();
    fireEvent.click(await screen.findByRole('button', { name: 'Đăng xuất' }));
    expect(await screen.findByRole('link', { name: 'Đăng nhập' })).toBeInTheDocument();
    expect(api.callsOf('POST /api/v1/auth/logout')).toHaveLength(1);
    expect(sessionStorage.getItem(`mu-draft:${String(ACCOUNT.id)}:address-book`)).toBeNull();
    expect(sessionStorage.getItem('mu-draft:99:address-book')).not.toBeNull();
  });

  it('embeds the address book inside the account hub when section=addresses', async () => {
    fakeVisitorApi({
      ...SIGNED_IN,
      ...AREAS,
      'GET /api/v1/loyalty': { body: MEMBERSHIP },
      'GET /api/v1/addresses': { body: [HOME] },
    });
    await showAccount('addresses');
    expect(await screen.findByRole('heading', { name: 'Nhà' })).toBeInTheDocument();
  });
});

describe('address book', () => {
  const showBook = async () => show(await AddressBookPage(localeOf('vi')));
  const addAddress = async (): Promise<void> => {
    await screen.findByText('Bạn chưa lưu địa chỉ giao hàng.');
    press('Thêm địa chỉ');
    type(/^Họ tên người nhận/, 'An Nguyễn');
    type(/^Số điện thoại/, '0900000001');
  };
  const chooseHome = async (): Promise<void> => {
    fireEvent.focus(screen.getByLabelText(/^Tỉnh\/Thành phố/));
    fireEvent.click(await screen.findByRole('option', { name: 'Thành phố Hồ Chí Minh' }));
    fireEvent.focus(screen.getByLabelText(/^Phường\/Xã/));
    fireEvent.click(await screen.findByRole('option', { name: 'Phường Bến Nghé' }));
    type(/^Số nhà, tên đường/, '1 Đường Thử');
  };

  it('keeps the chosen areas when only the contact or the street changes', async () => {
    const api = fakeVisitorApi({
      ...SIGNED_IN,
      ...AREAS,
      'GET /api/v1/addresses': { body: [HOME] },
      'PUT /api/v1/addresses/3': { body: HOME },
    });
    await showBook();
    expect(await screen.findByText('Đã lưu 1/20 địa chỉ')).toBeInTheDocument();
    press('Sửa địa chỉ');
    type(/^Số điện thoại/, '0911222333');
    press('Gửi');
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Gửi' })).not.toBeInTheDocument();
    });

    press('Sửa địa chỉ');
    type(/^Số nhà, tên đường/, '2 Đường Khác');
    press('Gửi');
    await waitFor(() => {
      expect(api.callsOf('PUT /api/v1/addresses/3')).toHaveLength(2);
    });

    expect(api.callsOf('PUT /api/v1/addresses/3')).toMatchObject([
      { expectedVersion: 2, delivery: HOME.delivery, shipping: { phone: '0911222333' } },
      {
        ...{ expectedVersion: 2, delivery: { ...HOME.delivery, street: '2 Đường Khác' } },
        shipping: { address: '2 Đường Khác' },
      },
    ]);
  });

  it('repeats the request key of an address whose answer got lost', async () => {
    let isFirst = true;
    const api = fakeVisitorApi({
      ...SIGNED_IN,
      ...AREAS,
      'GET /api/v1/addresses': { body: [] },
      'POST /api/v1/addresses': () => {
        if (!isFirst) return { status: 201, body: HOME };
        isFirst = false;
        throw new TypeError('Failed to fetch');
      },
    });
    await showBook();
    await addAddress();
    await chooseHome();
    press('Gửi');
    expect(await screen.findByText(/^Chưa kết nối được cửa hàng/)).toBeInTheDocument();
    press('Gửi');
    await waitFor(() => {
      expect(api.callsOf('POST /api/v1/addresses')).toHaveLength(2);
    });

    const [first, second] = api.callsOf('POST /api/v1/addresses');
    expect(second).toEqual(first);
    expect(first).toMatchObject({ requestKey: expect.stringMatching(/^[A-Za-z0-9:_-]{8,128}$/) });
  });

  it('saves the areas the customer chose from the lists of the carriers', async () => {
    const api = fakeVisitorApi({
      ...SIGNED_IN,
      ...AREAS,
      'GET /api/v1/addresses': { body: [] },
      'POST /api/v1/addresses': { status: 201, body: HOME },
    });
    await showBook();
    await addAddress();
    press('Gửi');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chọn tỉnh/thành, quận/huyện, phường/xã và nhập số nhà, tên đường.',
    );
    expect(api.callsOf('POST /api/v1/addresses')).toEqual([]);

    await chooseHome();
    press('Gửi');
    await waitFor(() => {
      expect(api.callsOf('POST /api/v1/addresses')).toMatchObject([
        {
          label: '1 Đường Thử, Phường Bến Nghé, Thành phố Hồ Chí Minh',
          shipping: { address: '1 Đường Thử', ward: 'Phường Bến Nghé', city: 'Thành phố Hồ Chí Minh' },
          delivery: HOME.delivery,
        },
      ]);
    });
  });

  it('removes an address after a question', async () => {
    const api = fakeVisitorApi({
      ...SIGNED_IN,
      ...AREAS,
      'GET /api/v1/addresses': { body: [HOME] },
      'POST /api/v1/addresses/3/remove': { body: { removed: true } },
    });
    await showBook();
    fireEvent.click(await screen.findByRole('button', { name: 'Xóa' }));
    const question = within(await screen.findByRole('dialog', { name: 'Xóa địa chỉ đã lưu?' }));
    expect(api.callsOf('POST /api/v1/addresses/3/remove')).toEqual([]);
    fireEvent.click(question.getByRole('button', { name: 'Xóa' }));
    await waitFor(() => {
      expect(api.callsOf('POST /api/v1/addresses/3/remove')).toEqual([{ expectedVersion: 2 }]);
    });
  });

  it('shows a retry alert instead of hanging on loading when the session check fails', async () => {
    let shouldFail = true;
    fakeVisitorApi({
      ...AREAS,
      [ME]: () => (shouldFail ? { status: 500 } : { body: { user: ACCOUNT } }),
      'GET /api/v1/addresses': { body: [HOME] },
    });
    await showBook();
    const alert = await screen.findByRole('alert');
    shouldFail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('heading', { name: 'Nhà' })).toBeInTheDocument();
  });

  it('sends the customer back to sign in when loading addresses answers 401', async () => {
    location.pathname = '/account/addresses';
    fakeVisitorApi({
      ...SIGNED_IN,
      ...AREAS,
      'GET /api/v1/addresses': { status: 401, body: { error: 'No.', code: 'unauthorized' } },
    });
    await showBook();
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith('/auth/signin?redirect=%2Faccount%2Faddresses');
    });
  });

  it('shows the rate-limit message and lets the customer retry when loading addresses answers 429', async () => {
    let isLimited = true;
    fakeVisitorApi({
      ...SIGNED_IN,
      ...AREAS,
      'GET /api/v1/addresses': () =>
        isLimited ? { status: 429, headers: { 'Retry-After': '120' } } : { body: [HOME] },
    });
    await showBook();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Bạn thao tác quá nhiều lần. Vui lòng thử lại sau 2 phút.');
    isLimited = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('heading', { name: 'Nhà' })).toBeInTheDocument();
  });

  it('preserves a new address draft and its request key across 401 sign-in and isolates other accounts', async () => {
    location.pathname = '/account/addresses';
    const firstApi = fakeVisitorApi({
      ...SIGNED_IN,
      ...AREAS,
      'GET /api/v1/addresses': { body: [] },
      'POST /api/v1/addresses': { status: 401, body: { error: 'Expired', code: 'unauthorized' } },
    });
    await showBook();
    await addAddress();
    type(/^Tên địa chỉ/, 'Công ty');
    type(/^Ghi chú/, 'Gọi trước khi giao');
    await chooseHome();
    press('Gửi');
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith('/auth/signin?redirect=%2Faccount%2Faddresses');
    });
    const [firstSent] = firstApi.callsOf('POST /api/v1/addresses');
    expect(firstSent).toMatchObject({
      label: 'Công ty',
      requestKey: expect.stringMatching(/^[A-Za-z0-9:_-]{8,128}$/),
    });

    // A different account must not see the saved draft.
    cleanup();
    fakeVisitorApi({
      [ME]: { body: { user: { ...ACCOUNT, id: 99 } } },
      ...AREAS,
      'GET /api/v1/addresses': { body: [] },
    });
    await showBook();
    expect(await screen.findByText('Bạn chưa lưu địa chỉ giao hàng.')).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Tên địa chỉ/)).toBeNull();

    // Returning as the original account restores the editor with all entered fields and reuses the request key.
    cleanup();
    const secondApi = fakeVisitorApi({
      ...SIGNED_IN,
      ...AREAS,
      'GET /api/v1/addresses': { body: [] },
      'POST /api/v1/addresses': { status: 201, body: HOME },
    });
    await showBook();
    expect(await screen.findByLabelText(/^Tên địa chỉ/)).toHaveValue('Công ty');
    expect(screen.getByLabelText(/^Họ tên người nhận/)).toHaveValue('An Nguyễn');
    expect(screen.getByLabelText(/^Số điện thoại/)).toHaveValue('0900000001');
    expect(screen.getByLabelText(/^Ghi chú/)).toHaveValue('Gọi trước khi giao');
    expect(screen.getByLabelText(/^Số nhà, tên đường/)).toHaveValue('1 Đường Thử');

    press('Gửi');
    await waitFor(() => {
      expect(secondApi.callsOf('POST /api/v1/addresses')).toHaveLength(1);
    });
    expect(secondApi.callsOf('POST /api/v1/addresses')[0]).toEqual(firstSent);
    await waitFor(() => {
      expect(sessionStorage.length).toBe(0);
    });
  });

  it('restores edits to an existing address after 401 sign-in and clears the draft once saved', async () => {
    location.pathname = '/account/addresses';
    fakeVisitorApi({
      ...SIGNED_IN,
      ...AREAS,
      'GET /api/v1/addresses': { body: [HOME] },
      'PUT /api/v1/addresses/3': { status: 401, body: { error: 'Expired', code: 'unauthorized' } },
    });
    await showBook();
    expect(await screen.findByText('Đã lưu 1/20 địa chỉ')).toBeInTheDocument();
    press('Sửa địa chỉ');
    type(/^Số điện thoại/, '0911222333');
    type(/^Số nhà, tên đường/, '2 Đường Khác');
    press('Gửi');
    await waitFor(() => {
      expect(router.replace).toHaveBeenCalledWith('/auth/signin?redirect=%2Faccount%2Faddresses');
    });

    cleanup();
    const secondApi = fakeVisitorApi({
      ...SIGNED_IN,
      ...AREAS,
      'GET /api/v1/addresses': { body: [HOME] },
      'PUT /api/v1/addresses/3': { body: HOME },
    });
    await showBook();
    expect(await screen.findByLabelText(/^Số điện thoại/)).toHaveValue('0911222333');
    expect(screen.getByLabelText(/^Số nhà, tên đường/)).toHaveValue('2 Đường Khác');
    press('Gửi');
    await waitFor(() => {
      expect(secondApi.callsOf('PUT /api/v1/addresses/3')).toMatchObject([
        { expectedVersion: 2, shipping: { phone: '0911222333', address: '2 Đường Khác' } },
      ]);
    });
    await waitFor(() => {
      expect(sessionStorage.length).toBe(0);
    });
  });

  it('ignores a late 401 from the previous account address lookup after another account signs in', async () => {
    location.pathname = '/account/addresses';
    let currentUser = ACCOUNT;
    const otherAddress = { ...HOME, id: 8, label: 'Văn phòng B' };
    fakeVisitorApi({
      ...AREAS,
      [ME]: () => ({ body: { user: currentUser } }),
      'GET /api/v1/addresses': { body: [otherAddress] },
    });

    let addressCalls = 0;
    let markFirstStarted: (() => void) | undefined;
    const firstStarted = new Promise<void>((resolve) => {
      markFirstStarted = resolve;
    });
    let releaseFirst: (() => void) | undefined;
    const baseFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (target: Request | string, init?: RequestInit): Promise<Response> => {
      const url = typeof target === 'string' ? target : target.url;
      const method = typeof target === 'string' ? (init?.method ?? 'GET') : target.method;
      if (method === 'GET' && new URL(url, globalThis.location.href).pathname === '/api/v1/addresses') {
        addressCalls += 1;
        if (addressCalls === 1) {
          markFirstStarted?.();
          await new Promise<void>((resolve) => {
            releaseFirst = resolve;
          });
          return new Response(JSON.stringify({ error: 'Expired', code: 'unauthorized' }), {
            status: 401,
            headers: { 'content-type': 'application/json' },
          });
        }
      }
      return baseFetch(target, init);
    });

    await showBook();
    await firstStarted;

    currentUser = { ...ACCOUNT, id: 99, firstName: 'Bình', email: 'b@shop.example' };
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(await screen.findByRole('heading', { name: 'Văn phòng B' })).toBeInTheDocument();

    await act(async () => {
      releaseFirst?.();
      await Promise.resolve();
    });
    expect(screen.getByRole('heading', { name: 'Văn phòng B' })).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
  });
});
