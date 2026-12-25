import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConsentBannerIsland } from '@/features/consent/islands/consent-banner.island';
import { ConsentSettingsIsland } from '@/features/shell/islands/footer-buttons.island';
import { MarketingTagsIsland } from '@/features/consent/islands/marketing-tags.island';
import { hasTags } from '@/features/consent/tags';
import { trackAdd, trackPurchase, trackView } from '@/features/consent/tracking';
import { QuickContactIsland } from '@/features/contact/islands/quick-contact.island';
import { RewardCelebrationIsland } from '@/features/loyalty/islands/reward-celebration.island';
import { SaleSplashIsland } from '@/features/sales/islands/sale-splash.island';
import { SessionProvider } from '@/features/session/islands/session-provider.island';
import { getStorefrontEnv } from '@/lib/env';
import { orderOf } from './checkout-fixtures';
import { saleEventOf } from './fake-shop-api';
import { PageTexts } from '@/i18n/page-texts';
import { renderPage } from './render-page';
import { ACCOUNT, fakeVisitorApi } from './visitor-api';

const place = vi.hoisted(() => ({ pathname: '/' }));
vi.mock('@/i18n/navigation', () => ({
  usePathname: () => place.pathname,
  useRouter: () => ({ push: vi.fn() }),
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
vi.mock('next/script', () => ({
  default: ({ id, src }: { readonly id: string; readonly src?: string }) => <i data-testid={id} data-source={src} />,
}));

const ME = 'GET /api/v1/auth/me';
const SAVED = 'GET /api/v1/wishlist/ids';
const SALES = 'GET /api/v1/sales';
const RECENT = 'GET /api/v1/promotions/rewards/recent';
const CONSENT = 'POST /api/v1/consent';

const afterAWhile = (): Promise<void> =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(3000);
    // The announcement is loaded when there is one.
    await vi.dynamicImportSettled();
  });

beforeEach(() => {
  place.pathname = '/';
  localStorage.clear();
  sessionStorage.clear();
  document.cookie = 'consent=; Max-Age=0; Path=/';
  // Without motion numbers and dialogs are there, or gone, at once.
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
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the button to reach the shop', () => {
  it('opens the channels, and closes with Escape or a press beside it', () => {
    renderPage(
      <PageTexts locale="vi" namespaces={['contactHub']}>
        <QuickContactIsland />
      </PageTexts>,
    );
    const open = (): void => {
      fireEvent.click(screen.getByRole('button', { name: 'Liên hệ nhanh' }));
    };
    open();
    expect(screen.getByRole('link', { name: /Gọi hotline/ })).toHaveAttribute('href', expect.stringMatching(/^tel:/));
    expect(screen.getByRole('link', { name: /Nhắn Zalo/ })).toHaveAttribute('target', '_blank');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('link', { name: /Nhắn Zalo/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Liên hệ nhanh' })).toHaveFocus();
    open();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it.each(['/contact', '/cart', '/assistant', '/thank-you'])('stays away from %s', (pathname) => {
    place.pathname = pathname;
    renderPage(<QuickContactIsland />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('the announcement of a sale', () => {
  const small = saleEventOf(1, 'running', -10);
  const big = { ...saleEventOf(4, 'running', -10), title: 'Đợt lớn', maximumPercent: 40 };
  const upcoming = { ...saleEventOf(5, 'upcoming', 24), maximumPercent: 70 };

  it('shows the running sale with the highest discount once a day', async () => {
    vi.useFakeTimers();
    const { callsOf } = fakeVisitorApi({ [SALES]: { body: [small, upcoming, big] } });
    const { unmount } = renderPage(<SaleSplashIsland />);
    expect(callsOf(SALES)).toHaveLength(0);
    await afterAWhile();
    expect(screen.getByRole('dialog', { name: 'Đợt lớn' })).toBeInTheDocument();
    expect(screen.getByLabelText('-40%')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Săn sale ngay' })).toHaveAttribute('href', '/su-kien/4');
    fireEvent.click(screen.getByRole('button', { name: 'Để sau' }));
    await afterAWhile();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    unmount();

    // The next page load that day: the other sale has its turn, then none.
    const second = renderPage(<SaleSplashIsland />);
    await afterAWhile();
    expect(screen.getByRole('dialog', { name: small.title })).toBeInTheDocument();
    second.unmount();
    renderPage(<SaleSplashIsland />);
    await afterAWhile();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each(['/cart', '/auth/signin', '/su-kien/4', '/thank-you', '/user-profile'])(
    'interrupts nobody on %s',
    async (pathname) => {
      vi.useFakeTimers();
      place.pathname = pathname;
      const { callsOf } = fakeVisitorApi({ [SALES]: { body: [big] } });
      renderPage(<SaleSplashIsland />);
      await afterAWhile();
      expect(callsOf(SALES)).toHaveLength(0);
    },
  );

  it('waits for another day when something else asks for attention', async () => {
    vi.useFakeTimers();
    fakeVisitorApi({ [SALES]: { body: [big] } });
    renderPage(
      <>
        <div role="dialog" aria-label="Menu" />
        <SaleSplashIsland />
      </>,
    );
    await afterAWhile();
    expect(screen.queryByText('Đợt lớn')).not.toBeInTheDocument();
    expect(localStorage.getItem('mu-sale-seen:4')).toBeNull();
  });
});

describe('points that came while a customer was away', () => {
  const recentOf = (...points: readonly number[]) => ({
    balance: 120,
    latestId: 10 + points.length,
    rewards: points.map((value, index) => ({
      ...{ id: 11 + index, points: value, kind: 'earn' as const, reason: `Đơn hàng #${String(20 + index)}` },
    })),
  });
  const open = async (recent: ReturnType<typeof recentOf>, locale: 'vi' | 'en' = 'vi') => {
    vi.useFakeTimers();
    fakeVisitorApi({
      [ME]: { body: { user: ACCOUNT } },
      [SAVED]: { body: [] },
      [RECENT]: { body: recent },
    });
    renderPage(
      <SessionProvider>
        <RewardCelebrationIsland />
      </SessionProvider>,
      locale,
    );
    await afterAWhile();
    await afterAWhile();
  };

  it('only remembers where the points stand on the first visit of a device', async () => {
    await open(recentOf(18));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(localStorage.getItem('mu-reward-seen:7')).toBe('11');
  });

  it('tells of one with where it came from, and of the sum of several', async () => {
    localStorage.setItem('mu-reward-seen:7', '10');
    await open(recentOf(18));
    expect(screen.getByRole('dialog', { name: 'Điểm thưởng đã về ví' })).toBeInTheDocument();
    expect(screen.getByText('điểm', { selector: 'span' }).parentElement).toHaveTextContent('+18điểm');
    expect(screen.getByText('Đơn hàng #20')).toBeInTheDocument();
    expect(screen.getByText('Số dư 120 điểm')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xem ví điểm' })).toHaveAttribute(
      'href',
      '/user-profile?section=membership',
    );
  });

  it('is told in English without the Vietnamese words of the server', async () => {
    localStorage.setItem('mu-reward-seen:7', '10');
    await open(recentOf(18, 5), 'en');
    expect(screen.getByText('points', { selector: 'span' }).parentElement).toHaveTextContent('+23points');
    expect(screen.getByText('From 2 recent purchases')).toBeInTheDocument();
  });

  it('says nothing when points were taken back', async () => {
    localStorage.setItem('mu-reward-seen:7', '10');
    await open(recentOf(5, -5));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('the consent to measure ads', () => {
  const { tagIds } = getStorefrontEnv({
    ...{
      NODE_ENV: 'test',
      META_PIXEL_ID: '1234567890',
      GOOGLE_TAG_ID: 'AW-123456',
      GOOGLE_ADS_CONVERSION_LABEL: 'Kauf',
    },
    TIKTOK_PIXEL_ID: "x');alert('1",
  });
  const open = () => {
    const api = fakeVisitorApi({ [CONSENT]: { status: 201 }, [ME]: { body: { user: null } } });
    renderPage(
      <>
        <MarketingTagsIsland ids={tagIds} />
        <ConsentBannerIsland />
        <ConsentSettingsIsland label="Tùy chọn cookie" />
      </>,
    );
    return api;
  };
  const stubTags = () => {
    const tags = { fbq: vi.fn(), gtag: vi.fn(), ttq: { track: vi.fn(), page: vi.fn() } };
    for (const [name, tag] of Object.entries(tags)) vi.stubGlobal(name, tag);
    return tags;
  };

  it('is not asked for without a tag, and no broken id becomes one', () => {
    expect(tagIds.tiktokPixelId).toBeUndefined();
    expect(hasTags(tagIds)).toBe(true);
    expect(hasTags(getStorefrontEnv({ NODE_ENV: 'test', GOOGLE_ADS_CONVERSION_LABEL: 'Kauf' }).tagIds)).toBe(false);
  });

  it('loads nothing before the visitor agreed, or after they refused', async () => {
    const { callsOf } = open();
    expect(screen.queryByTestId('tag-meta')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Từ chối' }));
    expect(screen.queryByRole('dialog', { name: 'Cài đặt cookie' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('tag-meta')).not.toBeInTheDocument();
    expect(decodeURIComponent(document.cookie)).toContain('consent={"v":1,"analytics":false,"marketing":false}');
    await waitFor(() => {
      expect(callsOf(CONSENT)).toEqual([{ analytics: false, marketing: false }]);
    });
  });

  it('loads the tags with an id once they agreed, and can be changed later', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Chấp nhận tất cả' }));
    expect(screen.getByTestId('tag-meta')).toBeInTheDocument();
    expect(screen.getByTestId('tag-google-source')).toHaveAttribute(
      'data-source',
      expect.stringContaining('AW-123456'),
    );
    expect(screen.queryByTestId('tag-tiktok')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tùy chọn cookie' }));
    const marketing = screen.getByRole('checkbox', { name: 'Quảng cáo' });
    expect(marketing).toBeChecked();
    expect(screen.getByRole('dialog', { name: 'Cài đặt cookie' })).toHaveFocus();
    fireEvent.click(marketing);
    fireEvent.click(screen.getByRole('button', { name: 'Lưu lựa chọn' }));
    expect(screen.queryByTestId('tag-meta')).not.toBeInTheDocument();
    expect(decodeURIComponent(document.cookie)).toContain('"analytics":true,"marketing":false');
  });

  it('decides what the platforms hear', () => {
    const { fbq, gtag, ttq } = stubTags();
    open();
    trackView({ id: 2, name: 'RG Hi-Nu', priceVnd: 850_000 });
    expect(fbq).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Chấp nhận tất cả' }));

    trackAdd({ id: 2, name: 'RG Hi-Nu', priceVnd: 850_000, quantity: 2 });
    const amount = { value: 1_700_000, currency: 'VND' };
    expect(fbq).toHaveBeenLastCalledWith('track', 'AddToCart', {
      ...amount,
      content_ids: ['2'],
      content_type: 'product',
    });
    expect(ttq.track).toHaveBeenLastCalledWith('AddToCart', expect.objectContaining(amount));

    const order = orderOf({ id: 21, totalVnd: 880_000 });
    trackPurchase(order);
    trackPurchase(order);
    expect(fbq).toHaveBeenLastCalledWith('track', 'Purchase', expect.objectContaining({ value: 880_000 }), {
      eventID: '21',
    });
    expect(fbq).toHaveBeenCalledTimes(2);
    expect(gtag).toHaveBeenLastCalledWith('event', 'conversion', {
      send_to: 'AW-123456/Kauf',
      value: 880_000,
      currency: 'VND',
      transaction_id: '21',
    });
  });
});
