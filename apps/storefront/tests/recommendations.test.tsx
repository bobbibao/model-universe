import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { type AnchorHTMLAttributes, type ReactNode, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toProductCardData } from '@/features/catalog/utils/product-card';
import { recordSearch } from '@/features/recommendations/utils/behavior';
import { RecommendationShelf } from '@/features/recommendations/components/recommendation-shelf';
import { CatalogVisit, ProductVisit } from '@/features/recommendations/components/visit';
import { ReviewReminder } from '@/features/reviews/components/review-reminder';
import { SessionProvider } from '@/features/session/components/session-provider';
import { Attribution } from '@/features/shell/components/attribution';
import { PageTexts } from '@/i18n/page-texts';
import { ON_SALE, RX_78 } from './fake-shop-api';
import { renderPage } from './render-page';
import { ACCOUNT, fakeVisitorApi } from './visitor-api';

const page = vi.hoisted(() => ({ path: '/' }));
vi.mock('@/i18n/navigation', () => ({
  usePathname: () => page.path,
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

const CARD = toProductCardData(RX_78);
const LIST = 'GET /api/v1/recommendations';
const EVENTS = 'POST /api/v1/recommendations/events';
const itemOf = (product: typeof RX_78, strategy: string) => ({
  ...{ product, strategy, reason: 'popular' },
  ...{ savingVnd: null, hasPreownedOption: false, freeShippingGapVnd: null },
});
const ANSWER = {
  isEnabled: true,
  strategy: 'for_you',
  items: [],
  sections: [
    { strategy: 'for_you', items: [itemOf(RX_78, 'for_you')] },
    { strategy: 'trending', items: [itemOf(ON_SALE, 'trending')] },
  ],
};

const show = (rail: ReactNode) =>
  renderPage(
    <PageTexts locale="vi" namespaces={['recommendations']}>
      {rail}
    </PageTexts>,
  );
const leave = (): void => {
  window.dispatchEvent(new Event('pagehide'));
};

beforeEach(() => {
  page.path = '/';
  localStorage.clear();
  // Everything is in view.
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private readonly tell: (entries: readonly { isIntersecting: boolean }[]) => void) {}
      observe = (): void => {
        this.tell([{ isIntersecting: true }]);
      };
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the recommendations', () => {
  it('go by what this browser did, and tell what was shown and followed', async () => {
    localStorage.setItem('model-universe.recently-viewed.v1', JSON.stringify([{ id: 7, name: 'x' }, { id: 'y' }, 3]));
    localStorage.setItem('model-universe.recent-searches.v1', JSON.stringify(['sazabi', 4, 'mg']));
    const { callsOf, queriesOf } = fakeVisitorApi({ [LIST]: { body: ANSWER }, [EVENTS]: { status: 204 } });
    show(<RecommendationShelf surface="home" />);

    await screen.findByRole('tab', { name: 'Dành cho bạn' });
    expect(screen.getByRole('heading', { name: 'Hợp gu sưu tầm của bạn' })).toBeInTheDocument();
    const [{ sessionKey = '', ...query } = {}] = queriesOf(LIST);
    expect(query).toEqual({ surface: 'home', limit: '10', recentIds: '7', recentQueries: 'sazabi|mg' });
    expect(sessionKey).toMatch(/^[\w-]{8,64}$/);

    const about = { sessionKey, surface: 'home', sourceProductId: null };
    const first = { ...about, productId: 10, strategy: 'for_you' };
    await waitFor(() => {
      expect(callsOf(EVENTS)).toEqual([{ ...first, eventType: 'rec_impression' }]);
    });
    fireEvent.click(screen.getAllByRole('link', { name: /MG RX-78-2/ })[0]!);
    fireEvent.click(screen.getByRole('tab', { name: 'Xu hướng' }));
    expect(await screen.findByRole('heading', { name: 'Đang được săn đón nhiều nhất' })).toBeInTheDocument();
    await waitFor(() => {
      expect(callsOf(EVENTS).slice(1)).toEqual([
        { ...first, eventType: 'rec_click' },
        { ...about, eventType: 'rec_impression', productId: 12, strategy: 'trending' },
      ]);
    });
  });

  it('look at the bag, and ask again when it changes', async () => {
    const { queriesOf } = fakeVisitorApi({ [LIST]: { body: ANSWER }, [EVENTS]: { status: 204 } });
    // The amount arrives after the goods.
    const BagPage = () => {
      const [subtotalVnd, setSubtotalVnd] = useState(0);
      return (
        <>
          <button
            type="button"
            onClick={() => {
              setSubtotalVnd(500_000);
            }}
          >
            Cộng
          </button>
          <RecommendationShelf surface="cart" bag={{ productIds: [3, 4], subtotalVnd }} />
        </>
      );
    };
    show(<BagPage />);
    await waitFor(() => {
      expect(queriesOf(LIST).at(-1)).toMatchObject({ surface: 'cart', cartProductIds: '3,4', cartSubtotalVnd: '0' });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cộng' }));
    await waitFor(() => {
      expect(queriesOf(LIST).at(-1)).toMatchObject({ cartSubtotalVnd: '500000' });
    });
  });

  it.each([
    ['are switched off', { body: { ...ANSWER, isEnabled: false } }],
    ['are empty', { body: { ...ANSWER, sections: [] } }],
    ['cannot be read', { status: 500, body: { error: 'No.', code: 'internal' } }],
  ])('give way to the related products when they %s', async (_, answer) => {
    const { queriesOf } = fakeVisitorApi({ [LIST]: answer });
    show(<RecommendationShelf surface="product_detail" productId={10} related={[CARD]} />);
    await waitFor(() => {
      expect(queriesOf(LIST)).toHaveLength(1);
    });
    expect(queriesOf(LIST)[0]).toMatchObject({ productId: '10' });
    expect(await screen.findByRole('heading', { name: 'Có thể bạn sẽ thích' })).toBeInTheDocument();
  });
});

describe('what a visitor does', () => {
  it('is told of a product: the view, and the time when it was long enough', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { callsOf } = fakeVisitorApi({ [EVENTS]: { status: 204 } });
    const { unmount } = render(<ProductVisit productId={10} name="RG Hi-Nu" priceVnd={850_000} card={CARD} />);
    vi.advanceTimersByTime(3000);
    leave();
    vi.advanceTimersByTime(3000);
    leave();
    unmount();
    await waitFor(() => {
      expect(callsOf(EVENTS)).toMatchObject([
        { eventType: 'product_view', productId: 10, surface: 'product_detail' },
        { eventType: 'dwell', productId: 10, dwellMs: 6000 },
      ]);
    });
    expect(localStorage.getItem('model-universe.recently-viewed.v1')).toBe(JSON.stringify([{ id: 10, card: CARD }]));
  });

  it('is told of a search or a category, and searches are kept once', async () => {
    const { callsOf } = fakeVisitorApi({ [EVENTS]: { status: 204 } });
    const { rerender } = render(<CatalogVisit search="Sazabi" categorySlug={null} />);
    rerender(<CatalogVisit search="" categorySlug="mo-hinh-gunpla" />);
    rerender(<CatalogVisit search="" categorySlug={null} />);
    recordSearch('x', null);
    recordSearch(' sazabi ', null);
    await waitFor(() => {
      expect(callsOf(EVENTS)).toMatchObject([
        { eventType: 'search', searchQuery: 'Sazabi', categorySlug: null, surface: 'catalog' },
        { eventType: 'category_view', categorySlug: 'mo-hinh-gunpla' },
        { eventType: 'search', searchQuery: 'sazabi' },
      ]);
    });
    expect(localStorage.getItem('model-universe.recent-searches.v1')).toBe('["sazabi"]');
  });
});

describe('the campaign that brought a visitor', () => {
  const COOKIE = /(?:^|; )attribution=([^;]*)/;
  const visit = (address: string): unknown => {
    globalThis.history.replaceState(null, '', address);
    render(<Attribution />).unmount();
    const value = COOKIE.exec(document.cookie)?.[1];
    return value === undefined ? undefined : JSON.parse(decodeURIComponent(value));
  };
  afterEach(() => {
    globalThis.history.replaceState(null, '', '/');
    document.cookie = 'attribution=; Max-Age=0; Path=/';
  });

  it('is remembered, and a visit without one changes nothing', () => {
    expect(visit('/vi')).toBeUndefined();
    const first = {
      ...{ utmSource: 'facebook', utmMedium: 'social', utmCampaign: 'tet', utmContent: null, utmTerm: null },
      ...{ clickId: 'abc', clickIdType: 'fbclid', landingPath: '/vi/su-kien' },
    };
    expect(visit('/vi/su-kien?utm_source=facebook&utm_medium=social&utm_campaign=%20tet%20&fbclid=abc')).toEqual(first);
    expect(visit('/vi/cua-hang?q=mg&utm_term=')).toEqual(first);
    expect(visit('/vi/cua-hang?gclid=xyz')).toMatchObject({
      ...{ utmSource: null, clickId: 'xyz', clickIdType: 'gclid', landingPath: '/vi/cua-hang' },
    });
  });
});

describe('the reminder to review', () => {
  const PENDING = 'GET /api/v1/reviews/pending';
  const pendingOf = (count: number) =>
    Array.from({ length: count }, (_, index) => ({ productId: index + 1, productName: 'MG', imageUrl: '/a.webp' }));
  const open = (count: number, role = 'USER') => {
    const api = fakeVisitorApi({
      'GET /api/v1/auth/me': { body: { user: { ...ACCOUNT, role } } },
      'GET /api/v1/wishlist': { body: [] },
      'GET /api/v1/restocks': { body: [] },
      [PENDING]: { body: pendingOf(count) },
    });
    const shown = renderPage(
      <PageTexts locale="vi" namespaces={['refusals', 'reviewForm', 'reviewRewards']}>
        <SessionProvider>
          <ReviewReminder />
        </SessionProvider>
      </PageTexts>,
    );
    return { ...api, ...shown };
  };

  it('leads to the products that wait, and stays away for a while on request', async () => {
    const { unmount } = open(2);
    expect(await screen.findByText('2 sản phẩm chờ đánh giá')).toBeInTheDocument();
    expect(screen.getByText('Nhận đến +30 điểm khi đánh giá kèm ảnh')).toBeInTheDocument();
    const openButton = screen.getByRole('button', { name: 'Đánh giá ngay' });
    openButton.focus();
    fireEvent.click(openButton);
    expect(screen.getByRole('dialog', { name: 'Đánh giá nhận điểm' })).toBeInTheDocument();
    const closeButton = screen.getByRole('button', { name: 'Đóng' });
    expect(closeButton).toHaveFocus();
    fireEvent.click(closeButton);
    expect(openButton).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Để sau' }));
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    unmount();

    const again = open(2);
    await waitFor(() => {
      expect(again.callsOf(PENDING)).toHaveLength(1);
    });
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    again.unmount();

    // One more product was delivered.
    open(3);
    expect(await screen.findByText('3 sản phẩm chờ đánh giá')).toBeInTheDocument();
  });

  it.each([
    ['/cart', 'USER'],
    ['/san-pham/mg-rx-78-2-new', 'USER'],
    ['/', 'ADMIN'],
  ])('does not ask on %s for a %s', async (path, role) => {
    page.path = path;
    const { callsOf } = open(1, role);
    await waitFor(() => {
      expect(callsOf('GET /api/v1/auth/me')).toHaveLength(1);
    });
    expect(callsOf(PENDING)).toHaveLength(0);
  });
});
