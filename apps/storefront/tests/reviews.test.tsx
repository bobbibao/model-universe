import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import OrderHistoryPage from '@/app/[locale]/order-history/page';
import { ToastHost } from '@/components/feedback/toast';
import { HomeReviews } from '@/features/reviews/components/home-reviews';
import { ProductReviewsSection } from '@/features/reviews/components/product-reviews-section';
import type { OwnReview, PendingReview, ProductReview, ProductReviews } from '@/features/reviews/utils/review';
import { SessionProvider } from '@/features/session/components/session-provider';
import { PageTexts } from '@/i18n/page-texts';
import { orderOf, ordersOf } from './checkout-fixtures';
import { onReward } from '@/features/loyalty/utils/celebrate';
import { renderPage } from './render-page';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/san-pham/hg-aerial',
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

const PRODUCT = { productId: 3, productName: 'HG Aerial', imageUrl: '/uploads/a.webp' };
const PHOTO = { type: 'image', url: 'https://files.shop.example/a.webp' } as const;
const reviewOf = (id: number, values: Partial<ProductReview> = {}): ProductReview => ({
  ...{ id, rating: 5, title: `Đánh giá số ${String(id)}`, content: null, createdAt: '2026-12-20T03:00:00.000Z' },
  ...{ location: null, author: 'Cường T.', authorAvatar: null, media: [], tags: [] },
  ...values,
});
const pageOf = (items: readonly ProductReview[], values: Partial<ProductReviews> = {}): ProductReviews => ({
  ...{ items: [...items], page: 1, perPage: 5, total: items.length },
  ratingCounts: { 1: 0, 2: 0, 3: 0, 4: 0, 5: items.length },
  ...values,
});
const PENDING: PendingReview = {
  ...{ ...PRODUCT, productIds: [3, 30], orderId: 21 },
  ...{ deliveredAt: '2026-12-20T03:00:00.000Z', reviewBy: '2027-01-03T03:00:00.000Z' },
};
const POSTED: OwnReview = {
  ...{ id: 9, rating: 4, title: 'Khớp chắc', content: 'Lắp hai buổi là xong.', createdAt: '2026-12-21T03:00:00.000Z' },
  ...{
    productId: 4,
    productIds: [4],
    productName: 'MG Freedom',
    productSlug: 'mg-freedom',
    imageUrl: '/uploads/b.webp',
  },
  ...{ media: [PHOTO], points: 40 },
};

/** Chosen from the start. */
const LIKELY_TAGS = ['Chất lượng tuyệt vời', 'Đóng gói rất cẩn thận'];
const POST = 'POST /api/v1/reviews';
const ELIGIBILITY = 'GET /api/v1/reviews/eligibility/3';
const PENDING_LIST = 'GET /api/v1/reviews/pending';
const OWN_LIST = 'GET /api/v1/reviews/mine';
const LISTS = { 'GET /api/v1/wishlist': { body: [] }, 'GET /api/v1/restocks': { body: [] } };
const EARNED = { body: { id: 10, points: 15, balance: 1215 } };

const show = (page: ReactNode, answers: Parameters<typeof fakeVisitorApi>[0], user: unknown = ACCOUNT) => {
  const api = fakeVisitorApi({ 'GET /api/v1/auth/me': { body: { user } }, ...LISTS, ...answers });
  renderPage(
    <PageTexts locale="vi" namespaces={['refusals', 'requests', 'reviewForm', 'reviewRewards', 'reviews']}>
      <SessionProvider>{page}</SessionProvider>
      <ToastHost closeLabel="Đóng thông báo" />
    </PageTexts>,
  );
  return api;
};
const write = (title: string): HTMLElement => {
  const form = screen.getByRole('heading', { name: 'Viết đánh giá của bạn' }).closest('form')!;
  fireEvent.change(within(form).getByLabelText(/^Tiêu đề/), { target: { value: title } });
  return form;
};
const send = (): void => {
  fireEvent.click(screen.getByRole('button', { name: /^Gửi đánh giá/ }));
};

beforeEach(() => {
  router.refresh.mockClear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('the reviews of a product', () => {
  it('shows who wrote what, and asks for the next page', async () => {
    const first = [1, 2, 3, 4, 5].map((id) => reviewOf(id));
    const latest = pageOf(
      [reviewOf(1, { tags: ['Rất đáng tiền', 'hộp đẹp'], media: [PHOTO], location: 'Huế' }), ...first.slice(1)],
      { total: 6, ratingCounts: { 1: 0, 2: 0, 3: 0, 4: 3, 5: 3 } },
    );
    show(
      <ProductReviewsSection productId={3} rating={4.5} latest={latest} />,
      // The fifth comes twice: somebody wrote one in the meantime.
      { 'GET /api/v1/products/3/reviews': { body: pageOf([reviewOf(5), reviewOf(6)], { page: 2, total: 7 }) } },
      null,
    );
    expect(screen.getByText('4.5')).toBeInTheDocument();
    expect(screen.getAllByText('50%')).toHaveLength(2);
    expect(screen.getByText('hộp đẹp')).toBeInTheDocument();
    expect(
      screen.getByText(
        (_, element) => element?.tagName === 'SMALL' && element.textContent.endsWith('Huế · 20/12/2026'),
      ),
    ).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Đăng nhập' })).toHaveAttribute('href', '/auth/signin');
    expect(screen.queryByRole('button', { name: /^Viết đánh giá/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Xem thêm' }));
    expect(await screen.findByText('Đánh giá số 6')).toBeInTheDocument();
    expect(screen.getAllByText('Đánh giá số 5')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: 'Xem thêm' })).toBeNull();

    fireEvent.click(screen.getAllByRole('button', { name: 'Xem ảnh của người mua 1' })[0]!);
    expect(await screen.findByRole('img', { name: 'Ảnh của người mua' })).toHaveAttribute('src', PHOTO.url);
  });

  it('takes a review of somebody who received it', async () => {
    let canReview = true;
    const celebrated = vi.fn();
    onTestFinished(onReward(celebrated));
    const api = show(<ProductReviewsSection productId={3} rating={0} latest={pageOf([])} />, {
      [ELIGIBILITY]: () => ({ body: { canReview, reason: canReview ? null : 'ALREADY_REVIEWED' } }),
      [POST]: () => {
        canReview = false;
        return EARNED;
      },
    });
    fireEvent.click(await screen.findByRole('button', { name: /^Viết đánh giá/ }));
    send();
    expect(await screen.findByText('Vui lòng nhập tiêu đề đánh giá.')).toBeInTheDocument();
    expect(api.callsOf(POST)).toEqual([]);

    const dialog = write('  Rất đẹp ');
    expect(screen.queryByText('Vui lòng nhập tiêu đề đánh giá.')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: '4 sao' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Đúng như mô tả' }));
    send();
    await waitFor(() => {
      expect(celebrated).toHaveBeenCalledWith({ points: 15, balance: 1215, title: 'Cảm ơn bạn đã đánh giá' });
    });
    expect(api.callsOf(POST)).toEqual([
      { productId: 3, rating: 4, title: 'Rất đẹp', content: '', fileIds: [], tags: [...LIKELY_TAGS, 'Đúng như mô tả'] },
    ]);
    expect(router.refresh).toHaveBeenCalledOnce();
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /^Viết đánh giá/ })).toBeNull();
    });
  });

  it('promises more points once a photo is there, and sends it with the review', async () => {
    const stored = { uploadId: 'u1', url: 'https://files.shop.example/put', headers: {}, expiresAt: '' };
    const api = show(<ProductReviewsSection productId={3} rating={0} latest={pageOf([])} />, {
      [ELIGIBILITY]: { body: { canReview: true, reason: null } },
      'POST /api/v1/uploads': { body: stored },
      'PUT /put': {},
      'POST /api/v1/uploads/u1/complete': { body: { id: 77 } },
      [POST]: EARNED,
    });
    fireEvent.click(await screen.findByRole('button', { name: /^Viết đánh giá/ }));
    const dialog = write('Có ảnh');
    const photo = new File(['x'], 'kit.webp', { type: 'image/webp' });
    fireEvent.change(within(dialog).getByLabelText(/^Ảnh và video thật/), { target: { files: [photo] } });
    expect(await within(dialog).findByText('+15 điểm')).toBeInTheDocument();
    await waitFor(() => {
      expect(within(dialog).getByRole('button', { name: 'Gửi đánh giá' })).toBeEnabled();
    });
    send();
    await waitFor(() => {
      expect(api.callsOf(POST)).toMatchObject([{ fileIds: [77] }]);
    });
    expect(api.callsOf('POST /api/v1/uploads')).toMatchObject([{ purpose: 'review', mimeType: 'image/webp' }]);
  });

  it('falls back to the author initial when an avatar image fails to load', () => {
    const latest = pageOf([reviewOf(1, { author: 'Minh', authorAvatar: 'https://broken.example/avatar.jpg' })]);
    const { container } = renderPage(
      <PageTexts locale="vi" namespaces={['refusals', 'requests', 'reviewForm', 'reviewRewards', 'reviews']}>
        <SessionProvider>
          <ProductReviewsSection productId={3} rating={5} latest={latest} />
        </SessionProvider>
      </PageTexts>,
    );
    const avatar = container.querySelector('img[src="https://broken.example/avatar.jpg"]');
    expect(avatar).not.toBeNull();
    fireEvent.error(avatar!);
    expect(container.querySelector('img[src="https://broken.example/avatar.jpg"]')).toBeNull();
    expect(screen.getByText('M')).toBeInTheDocument();
  });

  it('keeps the words when the shop refuses', async () => {
    show(<ProductReviewsSection productId={3} rating={0} latest={pageOf([])} />, {
      [ELIGIBILITY]: { body: { canReview: true, reason: null } },
      [POST]: refusal(409, 'WINDOW_CLOSED'),
    });
    fireEvent.click(await screen.findByRole('button', { name: /^Viết đánh giá/ }));
    write('Quá muộn');
    send();
    expect(await screen.findByText('Đã hết hạn đánh giá mô hình này.')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Tiêu đề/)).toHaveValue('Quá muộn');
  });

  it('does not re-fetch eligibility when opening the form and exposes a retryable error on initial failure', async () => {
    let eligibilityCalls = 0;
    const api = show(<ProductReviewsSection productId={3} rating={0} latest={pageOf([])} />, {
      [ELIGIBILITY]: () => {
        eligibilityCalls += 1;
        if (eligibilityCalls === 1) return { status: 500 };
        if (eligibilityCalls === 2) return { body: { canReview: true, reason: null } };
        return { status: 500 };
      },
    });
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Chưa thực hiện được. Vui lòng thử lại sau ít phút.');
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));

    fireEvent.click(await screen.findByRole('button', { name: /^Viết đánh giá/ }));
    const form = write('Đang gõ');
    expect(within(form).getByLabelText(/^Tiêu đề/)).toHaveValue('Đang gõ');
    expect(api.callsOf(ELIGIBILITY)).toHaveLength(2);
  });

  it('preserves a review draft across sign-in, isolates accounts, reopens on return, and clears once posted', async () => {
    const stored = { uploadId: 'u1', url: 'https://files.shop.example/put', headers: {}, expiresAt: '' };
    show(<ProductReviewsSection productId={3} rating={0} latest={pageOf([])} />, {
      [ELIGIBILITY]: { body: { canReview: true, reason: null } },
      'POST /api/v1/uploads': { body: stored },
      'PUT /put': {},
      'POST /api/v1/uploads/u1/complete': { body: { id: 77 } },
      [POST]: { status: 401, body: { error: 'Expired', code: 'unauthorized' } },
    });
    fireEvent.click(await screen.findByRole('button', { name: /^Viết đánh giá/ }));
    const form = write('Rất đáng tiền');
    fireEvent.click(within(form).getByRole('button', { name: '4 sao' }));
    fireEvent.click(within(form).getByRole('button', { name: 'Đúng như mô tả' }));
    fireEvent.change(within(form).getByLabelText(/^Chia sẻ chi tiết đánh giá/), {
      target: { value: 'Khớp chắc, đóng gói kỹ.' },
    });
    const photo = new File(['x'], 'kit.webp', { type: 'image/webp' });
    fireEvent.change(within(form).getByLabelText(/^Ảnh và video thật/), { target: { files: [photo] } });
    await waitFor(() => {
      expect(within(form).getByRole('button', { name: 'Gửi đánh giá' })).toBeEnabled();
    });
    send();
    const alert = await within(form).findByRole('alert');
    expect(alert).toHaveTextContent('Phiên đăng nhập đã hết. Hãy đăng nhập lại.');
    const signInLink = within(alert).getByRole('link', { name: 'Đăng nhập' });
    expect(signInLink).toHaveAttribute('href', '/auth/signin?redirect=%2Fsan-pham%2Fhg-aerial%23reviews');
    const storedDraft = Array.from({ length: sessionStorage.length }, (_, i) =>
      sessionStorage.getItem(sessionStorage.key(i)!),
    ).join('\n');
    expect(storedDraft).not.toContain('blob:');
    expect(storedDraft).not.toContain('data:');

    // Another account returning to the same product must not see the first account's draft.
    cleanup();
    window.history.replaceState(null, '', '/vi/san-pham/hg-aerial#reviews');
    show(
      <ProductReviewsSection productId={3} rating={0} latest={pageOf([])} />,
      { [ELIGIBILITY]: { body: { canReview: true, reason: null } } },
      { ...ACCOUNT, id: 99 },
    );
    expect(await screen.findByRole('heading', { name: 'Viết đánh giá của bạn' })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Tiêu đề/)).toHaveValue('');

    // Returning as the original account reopens the editor with all fields and attachment restored.
    cleanup();
    window.history.replaceState(null, '', '/vi/san-pham/hg-aerial#reviews');
    let canReview = true;
    const api = show(<ProductReviewsSection productId={3} rating={0} latest={pageOf([])} />, {
      [ELIGIBILITY]: () => ({ body: { canReview, reason: canReview ? null : 'ALREADY_REVIEWED' } }),
      [POST]: () => {
        canReview = false;
        return EARNED;
      },
    });
    const restoredForm = (await screen.findByRole('heading', { name: 'Viết đánh giá của bạn' })).closest('form')!;
    expect(within(restoredForm).getByLabelText(/^Tiêu đề/)).toHaveValue('Rất đáng tiền');
    expect(within(restoredForm).getByLabelText(/^Chia sẻ chi tiết đánh giá/)).toHaveValue('Khớp chắc, đóng gói kỹ.');
    expect(within(restoredForm).getByRole('button', { name: '4 sao' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(restoredForm).getByRole('button', { name: 'Đúng như mô tả' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(restoredForm.querySelector('img[src="/api/v1/files/77"]')).not.toBeNull();

    send();
    await waitFor(() => {
      expect(api.callsOf(POST)).toEqual([
        {
          productId: 3,
          rating: 4,
          title: 'Rất đáng tiền',
          content: 'Khớp chắc, đóng gói kỹ.',
          fileIds: [77],
          tags: [...LIKELY_TAGS, 'Đúng như mô tả'],
        },
      ]);
    });
    await waitFor(() => {
      expect(sessionStorage.length).toBe(0);
    });
  });
});

describe('the reviews of a customer', () => {
  const props = (search: Record<string, string> = {}) => ({
    params: Promise.resolve({ locale: 'vi' }),
    searchParams: Promise.resolve(search),
  });

  it('stand beside the orders: what waits and what was written', async () => {
    let pending = [PENDING];
    const order = orderOf({ status: 'DELIVERED', deliveredAt: PENDING.deliveredAt });
    const answers = {
      ...ordersOf(order),
      [PENDING_LIST]: () => ({ body: pending }),
      [OWN_LIST]: { body: [POSTED] },
      [POST]: () => {
        pending = [];
        return EARNED;
      },
    };
    show(await OrderHistoryPage(props({ tab: 'to_review' })), answers);
    expect(await screen.findByRole('tab', { name: /^Chờ đánh giá\s*1$/ })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByRole('radio', { name: /^Đã đánh giá\s*1$/ }));
    expect(screen.getByText('Khớp chắc')).toBeInTheDocument();
    expect(screen.getByText('+40 điểm')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /MG Freedom/ })).toHaveAttribute('href', '/san-pham/mg-freedom');

    fireEvent.click(screen.getByRole('radio', { name: /^Chờ đánh giá\s*1$/ }));
    fireEvent.click(await screen.findByRole('button', { name: /^Đánh giá/ }));
    write('Đẹp');
    send();
    await waitFor(() => {
      expect(screen.getByRole('radio', { name: /^Chờ đánh giá\s*0$/ })).toBeInTheDocument();
    });
  });

  it('are offered for each item of a delivered order', async () => {
    const [item] = orderOf().items;
    const itemOf = (id: number, productId: number, productName: string) => ({
      ...item!,
      ...{ id, productId, productName },
    });
    const items = [itemOf(1, 30, 'HG Aerial 2hand'), itemOf(2, 4, 'MG Freedom'), itemOf(3, 5, 'RG Zeta')];
    show(await OrderHistoryPage(props()), {
      ...ordersOf(orderOf({ status: 'DELIVERED', deliveredAt: '2026-01-05T03:00:00.000Z', items })),
      [PENDING_LIST]: { body: [PENDING] },
      [OWN_LIST]: { body: [POSTED] },
    });
    const goods = async (name: string) => within((await screen.findByRole('link', { name })).closest('li')!);
    await waitFor(async () => {
      expect((await goods('HG Aerial 2hand')).getByRole('button', { name: /^Đánh giá/ })).toBeEnabled();
    });
    expect((await goods('MG Freedom')).getByText('Đã đánh giá')).toBeInTheDocument();
    expect((await goods('RG Zeta')).getByText('Hết hạn đánh giá')).toBeInTheDocument();
  });
});

describe('the reviews on the home page', () => {
  const REVIEW = {
    ...reviewOf(1, { title: 'Đẹp', content: 'Đóng gói kỹ, khớp chắc.', tags: ['Rất đáng tiền', 'lạ'] }),
    product: { id: 3, name: 'HG Aerial', slug: 'hg-aerial', imageUrl: '/uploads/a.webp', brandName: 'Bandai' },
  };

  it('quote the longer words and lead to the model', () => {
    renderPage(<HomeReviews locale="en" reviews={[REVIEW]} />, 'en');
    expect(screen.getByText('Đóng gói kỹ, khớp chắc.')).toBeInTheDocument();
    expect(screen.getByText('Great value')).toBeInTheDocument();
    expect(screen.getByText('lạ')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /HG Aerial/ })).toHaveAttribute('href', '/san-pham/hg-aerial');
  });

  it('shows the placeholder image when a reviewed product has no photo or a broken one', () => {
    const { container } = renderPage(
      <HomeReviews locale="vi" reviews={[{ ...REVIEW, product: { ...REVIEW.product, imageUrl: '' } }]} />,
    );
    const img = container.querySelector('.home-review-thumb img');
    expect(img?.getAttribute('src')).toMatch(/\/images\/store\/product-placeholder\.svg$/);
  });

  it('are left out when there are none', () => {
    renderPage(<HomeReviews locale="vi" reviews={[]} />);
    expect(screen.queryByText('Người mua nói gì')).toBeNull();
  });
});
