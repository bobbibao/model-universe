import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DealsPage } from '@/features/promotions/pages/deals-page';
import {
  daysDone,
  type MyPromotions,
  prizeTextOf,
  type Promotions,
  takenPercent,
} from '@/features/promotions/utils/promotions';
import { RewardCelebration } from '@/features/loyalty/components/reward-celebration';
import { SessionProvider } from '@/features/session/components/session-provider';
import { shortAmount } from '@/hooks/use-shop-format';
import { renderPage } from './render-page';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/uu-dai',
  useRouter: () => router,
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

const TERMS: Omit<Promotions['standing'][number], 'benefitType' | 'code' | 'id' | 'isClaimRequired' | 'title'> = {
  ...{ source: 'admin', description: null, discountPercent: 0, fixedAmountVnd: 0, maxDiscountVnd: null },
  ...{ maxShippingVnd: null, minOrderVnd: 0, cartType: 'any', minTier: null, isPersonal: false, usesLeft: null },
  ...{ onlyProducts: null, excludedProducts: null },
  ...{ startsAt: '2026-01-01T00:00:00.000Z', expiresAt: '2036-01-01T00:00:00.000Z' },
};
const SHIPPING: Promotions['standing'][number] = {
  ...TERMS,
  ...{ id: 1, code: 'FREESHIP30', title: 'Freeship 30K', benefitType: 'freeship', isClaimRequired: false },
  ...{ maxShippingVnd: 30_000, minOrderVnd: 500_000 },
};
const DROP: Promotions['drops'][number] = {
  ...TERMS,
  ...{ id: 2, title: 'Giảm 5% Gunpla', benefitType: 'discount', isClaimRequired: true, discountPercent: 5 },
  ...{ claimLimit: 50, remaining: 10 },
};
const PROMOTIONS: Promotions = {
  loyaltyOpen: true,
  standing: [SHIPPING],
  drops: [DROP, { ...DROP, id: 3, title: 'Mã đã hết', remaining: 0 }],
  wheelPrizes: [
    { id: 11, label: '+2 điểm' },
    { id: 12, label: 'Freeship 30K' },
    { id: 13, label: 'Giảm 3%' },
    { id: 14, label: 'Chúc may mắn' },
  ],
  missions: [
    { key: 'first_order', points: 30 },
    { key: 'review', points: 15 },
  ],
  events: [],
};
const mineOf = (values: Partial<MyPromotions> = {}): MyPromotions => ({
  member: {
    ...{ available: 120, lifetime: 160, tier: { name: 'BRONZE', points: 150 }, nextTier: null, rank: null },
    pending: { orders: 0, points: 0 },
  },
  checkIn: { doneToday: false, streak: 2, nextReward: { day: 3, points: 2, isFreeShipping: false } },
  spunToday: false,
  missions: [
    { key: 'first_order', claimed: false, ready: true },
    { key: 'review', claimed: false, ready: false },
  ],
  saved: [],
  referral: { code: 'HAKX7B', friends: 0, points: 0, canEnterCode: false },
  ...values,
});

const MINE = 'GET /api/v1/promotions/mine';
const LISTS = { 'GET /api/v1/wishlist': { body: [] }, 'GET /api/v1/restocks': { body: [] } };
const open = (answers: Parameters<typeof fakeVisitorApi>[0], locale: 'vi' | 'en' = 'vi', user: unknown = ACCOUNT) => {
  const api = fakeVisitorApi({ 'GET /api/v1/auth/me': { body: { user } }, ...LISTS, ...answers });
  renderPage(
    <SessionProvider>
      <DealsPage locale={locale} promotions={PROMOTIONS} events={[]} renderedAt="2026-12-24T03:00:00.000Z" />
      <RewardCelebration />
    </SessionProvider>,
    locale,
  );
  return api;
};
const press = async (name: string | RegExp) => {
  fireEvent.click(await screen.findByRole('button', { name }));
};

beforeEach(() => {
  sessionStorage.setItem('mu-reward-seen:7', '1');
  // Without motion the wheel stops at once.
  vi.spyOn(globalThis, 'matchMedia').mockImplementation(
    (media) =>
      ({
        matches: true,
        media,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }) as Partial<MediaQueryList> as MediaQueryList,
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  router.push.mockReset();
});

describe('the offers of a member', () => {
  it('checks in once a day and shows the points and the new balance', async () => {
    let mine = mineOf();
    const checkIn = { day: 3, streak: 3, points: 2, couponCode: null };
    open({
      [MINE]: () => ({ body: mine }),
      'POST /api/v1/promotions/checkin': () => {
        mine = mineOf({
          member: { ...mine.member, available: 122 },
          checkIn: { ...mine.checkIn, doneToday: true, streak: 3 },
        });
        return { body: checkIn };
      },
    });

    expect(await screen.findByText('Chuỗi hiện tại: 2/7 ngày')).toBeInTheDocument();
    await press('Điểm danh nhận 2 điểm');
    const dialog = within(await screen.findByRole('dialog', { name: 'Điểm danh ngày 3' }));
    await waitFor(() => {
      expect(dialog.getByText('điểm').parentElement).toHaveTextContent('+2điểm');
    });
    expect(await dialog.findByText('Số dư 122 điểm')).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Đóng' }));
    expect(await screen.findByRole('button', { name: 'Đã điểm danh hôm nay' })).toBeDisabled();
  });

  it('shows the price and disables the wheel below ten points', async () => {
    const mine = mineOf();
    const api = open({ [MINE]: { body: mineOf({ member: { ...mine.member, available: 9 } }) } });
    expect(await screen.findByRole('button', { name: 'Chưa đủ điểm' })).toBeDisabled();
    expect(screen.getByText(/Quay mất 10 điểm/)).toBeVisible();
    expect(api.callsOf('POST /api/v1/promotions/wheel')).toHaveLength(0);
  });

  it('subtracts the spin cost before showing the balance after a points prize', async () => {
    open({
      [MINE]: { body: mineOf() },
      'POST /api/v1/promotions/wheel': {
        body: { prizeId: 13, label: '+5 điểm', prize: { kind: 'points', points: 5 }, couponCode: null },
      },
    });
    await screen.findByText('Chuỗi hiện tại: 2/7 ngày');
    await press('Quay');
    expect(await screen.findByText('Số dư 115 điểm')).toBeInTheDocument();
  });

  it('tells the prize the server drew, with its code', async () => {
    const prize = { kind: 'voucher', percent: 3, maxDiscountVnd: 50_000, minOrderVnd: 500_000 };
    open(
      {
        [MINE]: { body: mineOf() },
        'POST /api/v1/promotions/wheel': { body: { prizeId: 13, label: 'Giảm 3%', prize, couponCode: 'WVC261224-7' } },
      },
      'en',
    );
    await screen.findByText('Current streak: 2/7 days');
    await press('Spin');
    const dialog = within(await screen.findByRole('dialog', { name: 'Lucky wheel: 3% off' }));
    expect(dialog.getByText('WVC261224-7')).toBeInTheDocument();
  });

  it('tells a prize that the shop added after the page was loaded', async () => {
    const prize = { kind: 'voucher', percent: 9, maxDiscountVnd: 50_000, minOrderVnd: 0 };
    open({
      [MINE]: { body: mineOf() },
      'POST /api/v1/promotions/wheel': { body: { prizeId: 99, label: 'Quà Tết', prize, couponCode: 'WVC261224-7' } },
    });
    await screen.findByText('Chuỗi hiện tại: 2/7 ngày');
    await press('Quay');
    expect(await screen.findByRole('dialog', { name: 'Vòng quay may mắn: Quà Tết' })).toBeInTheDocument();
  });

  it('closes the wheel while no prize is on it', async () => {
    fakeVisitorApi({ 'GET /api/v1/auth/me': { body: { user: ACCOUNT } }, ...LISTS, [MINE]: { body: mineOf() } });
    const promotions = { ...PROMOTIONS, wheelPrizes: [] };
    renderPage(
      <SessionProvider>
        <DealsPage locale="vi" promotions={promotions} events={[]} renderedAt="2026-12-24T03:00:00.000Z" />
      </SessionProvider>,
      'vi',
    );
    expect(await screen.findByRole('button', { name: 'Vòng quay đang tạm nghỉ' })).toBeDisabled();
    expect(screen.queryByText('Bạn còn 1 lượt quay hôm nay')).not.toBeInTheDocument();
  });

  it('saves a voucher and shows its code from then on', async () => {
    let mine = mineOf();
    const api = open({
      [MINE]: () => ({ body: mine }),
      'POST /api/v1/promotions/vouchers/2/claim': () => {
        mine = mineOf({ saved: [{ couponId: 2, code: 'LUU5' }] });
        return { body: { couponId: 2, code: 'LUU5' } };
      },
    });
    await screen.findByText('Chuỗi hiện tại: 2/7 ngày');
    expect(screen.getByText(/Đã dùng 80%/)).toBeInTheDocument();
    expect(screen.getByText('Hết lượt')).toBeInTheDocument();
    await press('Lưu mã');
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Đóng' }));
    expect(await screen.findByRole('button', { name: 'Đã lưu' })).toHaveAttribute('title', 'LUU5');
    expect(api.callsOf('POST /api/v1/promotions/vouchers/2/claim')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Lưu mã' })).toBeNull();
  });

  it('says why the shop refused, and reads again what the member did', async () => {
    const api = open({
      [MINE]: { body: mineOf() },
      'POST /api/v1/promotions/missions/first_order': refusal(409, 'MISSION_DONE'),
    });
    expect(await screen.findByRole('button', { name: 'Chưa hoàn thành' })).toBeDisabled();
    await press('Nhận điểm');
    expect(await screen.findByText('Bạn đã nhận thưởng nhiệm vụ này.')).toBeInTheDocument();
    await waitFor(() => {
      expect(api.callsOf(MINE)).toHaveLength(2);
    });
  });

  it('gives a member a code for friends, and says what it brought', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', Object.create(navigator, { clipboard: { value: { writeText } } }));
    open({ [MINE]: { body: mineOf({ referral: { code: 'HAKX7B', friends: 2, points: 100, canEnterCode: false } }) } });
    expect(await screen.findByText('HAKX7B')).toBeInTheDocument();
    expect(screen.getByText('2 người đã đăng ký, bạn nhận 100 điểm.')).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Mã giới thiệu')).toBeNull();
    await press('Sao chép mã giới thiệu');
    expect(writeText).toHaveBeenCalledWith('HAKX7B');
    await press('Gửi cho bạn bè');
    await waitFor(() => {
      expect(writeText).toHaveBeenLastCalledWith(`${location.origin}/vi/auth/signup?ref=HAKX7B`);
    });
  });

  it('lets a new member enter the code of a friend', async () => {
    const api = open({
      [MINE]: { body: mineOf({ referral: { code: 'HAKX7B', friends: 0, points: 0, canEnterCode: true } }) },
      'POST /api/v1/promotions/referral': { body: { points: 20 } },
    });
    fireEvent.change(await screen.findByPlaceholderText('Mã giới thiệu'), { target: { value: ' good22 ' } });
    fireEvent.submit(screen.getByPlaceholderText('Mã giới thiệu').closest('form')!);
    expect(await screen.findByRole('dialog', { name: 'Nhập mã giới thiệu' })).toBeInTheDocument();
    expect(api.callsOf('POST /api/v1/promotions/referral')).toEqual([{ code: 'good22' }]);
  });

  it('shows a guest the offers and asks to sign in for them', async () => {
    open({}, 'vi', null);
    expect(await screen.findByRole('link', { name: 'Đăng nhập' })).toHaveAttribute(
      'href',
      '/auth/signin?redirect=/uu-dai',
    );
    expect(screen.getByRole('button', { name: 'Sao chép mã' })).toHaveAttribute('title', 'FREESHIP30');
    await press('Quay');
    expect(await screen.findByText('Đăng nhập để có ưu đãi')).toBeInTheDocument();
  });

  it('lists the conditions of a voucher', async () => {
    open({ [MINE]: { body: mineOf() } });
    await screen.findByText('Freeship 30K', { selector: 'p' });
    fireEvent.click(screen.getAllByRole('button', { name: 'Chi tiết' })[0]!);
    const terms = within(await screen.findByRole('dialog', { name: 'Chi tiết: Freeship 30K' }));
    expect(terms.getByText(/Giảm phí vận chuyển, tối đa 30\.000/)).toBeInTheDocument();
    expect(terms.getByText(/Từ 500\.000 ₫ tiền sản phẩm/)).toBeInTheDocument();
  });

  it('shows an error with retry when member promotions fail to load', async () => {
    let shouldFail = true;
    open({ [MINE]: () => (shouldFail ? refusal(503, 'UNAVAILABLE') : { body: mineOf() }) });
    const alert = await screen.findByRole('alert');
    shouldFail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Chuỗi hiện tại: 2/7 ngày')).toBeInTheDocument();
  });

  it('shows retry instead of sign-in on the referral card when member promotions fail to load', async () => {
    let shouldFail = true;
    open({ [MINE]: () => (shouldFail ? refusal(503, 'UNAVAILABLE') : { body: mineOf() }) });
    await screen.findByRole('alert');

    const referralSection = document.getElementById('referral')!;
    expect(within(referralSection).queryByRole('link', { name: 'Đăng nhập để lấy mã' })).toBeNull();
    const retryButton = within(referralSection).getByRole('button', { name: 'Thử lại' });

    shouldFail = false;
    fireEvent.click(retryButton);
    expect(await within(referralSection).findByText('HAKX7B')).toBeInTheDocument();
  });

  it('shows an unavailable notice without dead anchor links when promotions fail on the server', () => {
    fakeVisitorApi({ 'GET /api/v1/auth/me': { body: { user: null } }, ...LISTS });
    renderPage(
      <SessionProvider>
        <DealsPage locale="vi" promotions={null} events={[]} renderedAt="2026-12-24T03:00:00.000Z" />
      </SessionProvider>,
      'vi',
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Chưa tải được ưu đãi lúc này. Vui lòng tải lại trang.');
    expect(screen.queryByRole('navigation', { name: 'Các mục ưu đãi' })).toBeNull();
  });

  it('names the voucher filter tablist and formats stubs without rounding by locale', () => {
    expect(shortAmount(1_250_000, 'vi')).toBe('1,25TR');
    expect(shortAmount(1_250_000, 'en')).toBe('1.25M');
    expect(shortAmount(45_500, 'vi')).toBe('45,5K');
    expect(shortAmount(45_500, 'en')).toBe('45.5K');
    expect(shortAmount(1_250_500, 'vi')).toBe('1,2505TR');
    expect(shortAmount(45_250, 'vi')).toBe('45,25K');

    const millionVoucher: Promotions['standing'][number] = {
      ...TERMS,
      ...{ id: 9, code: 'BIG15', title: 'Giảm lớn', benefitType: 'discount', isClaimRequired: false },
      ...{ fixedAmountVnd: 1_250_000, minOrderVnd: 5_000_000 },
    };
    const halfThousandShip: Promotions['standing'][number] = {
      ...TERMS,
      ...{ id: 10, code: 'SHIP455', title: 'Freeship 45,5K', benefitType: 'freeship', isClaimRequired: false },
      ...{ maxShippingVnd: 45_500, minOrderVnd: 300_000 },
    };
    const promotions: Promotions = { ...PROMOTIONS, standing: [millionVoucher, halfThousandShip], drops: [] };
    fakeVisitorApi({ 'GET /api/v1/auth/me': { body: { user: null } }, ...LISTS });

    const { unmount } = renderPage(
      <SessionProvider>
        <DealsPage locale="en" promotions={promotions} events={[]} renderedAt="2026-12-24T03:00:00.000Z" />
      </SessionProvider>,
      'en',
    );
    expect(screen.getByRole('tablist', { name: 'Vouchers' })).toBeInTheDocument();
    expect(screen.getByText('1.25M')).toBeInTheDocument();
    expect(screen.getByText('45.5K')).toBeInTheDocument();
    expect(screen.queryByText(/TR/)).toBeNull();
    unmount();

    renderPage(
      <SessionProvider>
        <DealsPage locale="vi" promotions={promotions} events={[]} renderedAt="2026-12-24T03:00:00.000Z" />
      </SessionProvider>,
      'vi',
    );
    expect(screen.getByRole('tablist', { name: 'Mã giảm giá' })).toBeInTheDocument();
    expect(screen.getByText('1,25TR')).toBeInTheDocument();
    expect(screen.getByText('45,5K')).toBeInTheDocument();
  });
});

describe('the numbers of the offers', () => {
  it('starts a new week after the seventh day', () => {
    const { nextReward } = mineOf().checkIn;
    expect(daysDone({ doneToday: true, streak: 7, nextReward })).toBe(7);
    expect(daysDone({ doneToday: false, streak: 7, nextReward })).toBe(0);
    expect(daysDone({ doneToday: true, streak: 9, nextReward })).toBe(2);
  });

  it('knows how much of a voucher is gone, and the prizes it can name', () => {
    expect(takenPercent({ claimLimit: 50, remaining: 10 })).toBe(80);
    expect(takenPercent({ claimLimit: null, remaining: null })).toBeNull();
    expect(prizeTextOf('+20 điểm')).toEqual({ key: 'wheelPrizePoints', values: { points: '20' } });
    expect(prizeTextOf('Freeship 30K')).toBeNull();
  });
});
