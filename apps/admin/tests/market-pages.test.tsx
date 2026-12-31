import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { errorsOf, EMPTY_FORM, missingOf, requestOf } from '../src/features/marketing/utils/draft';
import { product } from './catalog-fixtures';
import { refusal, signedIn, stubAdminApi } from './fake-admin-api';
import { openAdmin } from './render-admin';

type Answers = Parameters<typeof stubAdminApi>[0];

const AT = '2026-12-24T02:00:00.000Z';
const NOTHING = { items: [], page: 1, perPage: 20, total: 0 };
const ABC = { id: 3, name: 'Hobby ABC', website: 'https://abc.example', notes: null, isActive: true };

const openPage = (path: string, answers: Answers) => {
  const calls = stubAdminApi({
    'GET me': () => ({ body: signedIn('ADMIN') }),
    'POST agent/server/threads/search': () => ({ body: [] }),
    ...answers,
  });
  const sent = (call: string) => calls.filter((made) => made.call === call).map(({ body }) => body);
  return { sent, user: userEvent.setup(), ...openAdmin(path) };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('market data', () => {
  it.each([
    ['prices', 'Chưa có giá đối thủ nào.'],
    ['campaigns', 'Chưa có chương trình nào.'],
  ])('omits unavailable actions for staff viewing %s', async (tab, message) => {
    openPage(`/ai/market?tab=${tab}`, {
      'GET me': () => ({ body: { ...signedIn('STAFF'), scopes: ['ai'] } }),
      'GET market/competitors': () => ({ body: [ABC] }),
      [`GET market/${tab}`]: () => ({ body: NOTHING }),
    });
    expect(await screen.findByText(message)).toBeVisible();
  });

  it.each(['prices', 'campaigns'])('asks admins to add a competitor before entering %s', async (tab) => {
    openPage(`/ai/market?tab=${tab}`, {
      'GET market/competitors': () => ({ body: [] }),
      [`GET market/${tab}`]: () => ({ body: NOTHING }),
    });
    expect(await screen.findByText('Hãy thêm đối thủ trước ở mục “Đối thủ”.')).toBeVisible();
  });

  it('takes a competitor with a full address only', async () => {
    const { sent, user } = openPage('/ai/market', {
      'GET market/competitors': () => ({ body: [] }),
      'POST market/competitors': () => ({ status: 201, body: ABC }),
    });
    await user.click(await screen.findByRole('button', { name: 'Thêm đối thủ' }));
    await user.type(screen.getByLabelText(/^Tên đối thủ/), 'Hobby ABC');
    await user.type(screen.getByLabelText('Website riêng'), 'abc.example');
    await user.click(screen.getByRole('button', { name: 'Lưu đối thủ' }));
    expect(screen.getByText(/Hãy nhập địa chỉ đầy đủ/)).toBeInTheDocument();
    expect(sent('POST market/competitors')).toEqual([]);
    await user.clear(screen.getByLabelText('Website riêng'));
    await user.type(screen.getByLabelText('Website riêng'), 'https://abc.example');
    await user.click(screen.getByRole('button', { name: 'Lưu đối thủ' }));
    expect(await screen.findByText('Đã lưu Hobby ABC.')).toBeInTheDocument();
    expect(sent('POST market/competitors')).toEqual([
      { name: 'Hobby ABC', website: 'https://abc.example', notes: null, isActive: true },
    ]);
  });

  it('compares a price with ours, and adds one as whole VND', async () => {
    const price = {
      id: 1,
      competitor: { id: 3, name: 'Hobby ABC' },
      ourProduct: { id: 9, sku: 'MG-9', name: 'Freedom', listPriceVnd: 1_000_000 },
      url: null,
      isWatched: false,
      source: 'manual',
      title: null,
      priceVnd: 900_000,
      observedAt: AT,
      confidence: 1,
    };
    const { sent, user } = openPage('/ai/market?tab=prices', {
      'GET market/competitors': () => ({ body: [ABC] }),
      'GET market/prices': () => ({ body: { ...NOTHING, items: [price], total: 1 } }),
      'POST market/prices': () => ({ status: 201, body: price }),
    });
    expect(await screen.findByText('-10%')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Thêm giá' }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: 'Thêm giá' }));
    expect(sent('POST market/prices')).toEqual([]);
    await user.click(dialog.getByRole('combobox', { name: /Đối thủ/ }));
    await user.click(await screen.findByRole('option', { name: 'Hobby ABC' }));
    await user.type(dialog.getByLabelText(/^Giá của đối thủ/), '850000');
    await user.type(dialog.getByLabelText('Đường dẫn sản phẩm của đối thủ'), 'https://abc.example/9');
    await user.click(dialog.getByRole('button', { name: 'Thêm giá' }));
    await waitFor(() => {
      expect(sent('POST market/prices')).toMatchObject([
        { competitorId: 3, sku: null, priceVnd: 850_000, url: 'https://abc.example/9', isWatched: false },
      ]);
    });
  });

  it('names the rows of a file that are wrong', async () => {
    const { user } = openPage('/ai/market?tab=prices', {
      'GET market/competitors': () => ({ body: [ABC] }),
      'GET market/prices': () => ({ body: NOTHING }),
      'POST market/prices/import': () => ({
        status: 400,
        body: {
          error: 'no',
          code: 'invalid_request',
          reason: 'PRICE_FILE_INVALID',
          details: [
            { path: '12.price_vnd', message: 'x' },
            { path: '13.url', message: 'x' },
            { path: '14.title', message: 'x' },
          ],
        },
      }),
    });
    await user.upload(
      await screen.findByLabelText('Tệp CSV giá đối thủ'),
      new File(['a'], 'gia.csv', { type: 'text/csv' }),
    );
    expect(await screen.findByText('Dòng 12: giá phải là số nguyên từ 1 đến 1.000.000.000 đồng')).toBeVisible();
    expect(screen.getByText(/Dòng 13: .*https:.*255 ký tự/)).toBeVisible();
    expect(screen.getByText('Dòng 14: hãy nhập tên sản phẩm hợp lệ')).toBeVisible();
  });
});

describe('the campaigns of the agent', () => {
  it('describes monthly ad results by platform', async () => {
    const card = {
      month: '2026-12',
      revenueVnd: 0,
      attributedRevenueVnd: 0,
      incrementalProfitVnd: 0,
      spendVnd: 0,
      adCapVnd: 0,
      targetVnd: null,
      paceVnd: null,
      outcomes: {},
      platforms: [],
    };
    openPage('/ai/growth', { 'GET marketing/scorecard': () => ({ body: card }) });
    expect(await screen.findByText('Tháng này chưa có kết quả quảng cáo theo nền tảng.')).toBeVisible();
  });

  it('can all be stopped at once, and what is not confirmed is said', async () => {
    const { sent, user } = openPage('/ai/campaigns', {
      'GET marketing/campaigns': () => ({ body: { ...NOTHING, activeAds: 2 } }),
      'POST marketing/ads/pause': () => ({ body: { stoppedAds: 1, unconfirmedAds: 1 } }),
    });
    expect(await screen.findByText('Chiến dịch khuyến mãi và quảng cáo do AI tạo sẽ hiện tại đây.')).toBeVisible();
    await user.click(await screen.findByRole('button', { name: 'Tạm dừng toàn bộ quảng cáo' }));
    expect(sent('POST marketing/ads/pause')).toHaveLength(0);
    await user.click(await screen.findByRole('button', { name: 'Tạm dừng tất cả' }));
    expect(await screen.findByText(/1 quảng cáo chưa được nền tảng xác nhận/)).toBeInTheDocument();
    expect(sent('POST marketing/ads/pause')).toHaveLength(1);
  });
});

describe('a post or an ad of an admin', () => {
  const OPTIONS = {
    assets: [],
    products: [
      { id: 9, sku: 'MG-9', name: 'Freedom', imageUrl: '/a.jpg', listPriceVnd: 1_000_000, images: [] },
      { id: 10, sku: 'MG-10', name: 'Sazabi', imageUrl: '/b.jpg', listPriceVnd: 2_000_000, images: [] },
    ],
    modes: { facebook: 'live', meta: 'live', google: 'off', tiktok: 'off' },
  };
  const draftOf = (content: object = {}, state: object = {}) => ({
    id: 7,
    ref: 'draft-7',
    createdByUserId: 1,
    status: 'draft',
    content: { ...requestOf({ ...EMPTY_FORM, name: 'Hàng mới', message: 'Đã về' }), ...content },
    updatedAt: AT,
    campaignStatus: null,
    adStatus: null,
    postStatus: null,
    externalId: null,
    ...state,
  });

  it('keeps the list when its next page cannot be loaded, and loads that page on request', async () => {
    let isDown = false;
    let page = 1;
    const { user } = openPage('/marketing', {
      'GET marketing/drafts': () =>
        isDown
          ? refusal(500, 'INTERNAL_ERROR')
          : { body: { items: [draftOf({ name: `Bài trang ${String(page)}` })], page, perPage: 10, total: 30 } },
    });
    expect(await screen.findByText('Bài trang 1')).toBeInTheDocument();
    isDown = true;
    await user.click(screen.getByRole('button', { name: 'Trang 2' }));
    const retry = await screen.findByRole('button', { name: 'Thử lại' });
    expect(screen.getByText('Bài trang 1')).toBeInTheDocument();

    await user.click(retry);
    await waitFor(() => {
      const nextRetry = screen.getByRole('button', { name: 'Thử lại' });
      expect(nextRetry).not.toBe(retry);
      expect(nextRetry).toHaveFocus();
    });

    isDown = false;
    page = 2;
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Bài trang 2')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Thử lại' })).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Chiến dịch của nhân viên' })).toHaveFocus();
    });
  });

  it('is saved, then sent after a question; a refusal keeps the draft', async () => {
    const { sent, user, address } = openPage('/marketing/new', {
      'GET marketing/options': () => ({ body: OPTIONS }),
      'GET marketing/drafts/7': () => ({ body: draftOf() }),
      'POST marketing/drafts': () => ({ status: 201, body: draftOf() }),
      'POST marketing/drafts/7/publish': () => refusal(503, 'PLATFORM_ERROR'),
    });
    await user.type(await screen.findByLabelText(/^Tên chiến dịch/), 'Hàng mới');
    await user.click(screen.getByRole('button', { name: 'Đăng bài' }));
    expect(screen.getByText('Viết nội dung bài đăng.')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /Freedom/ }));
    expect(screen.getByLabelText(/Trang trong cửa hàng/)).toHaveValue('/san-pham/9');
    await user.type(screen.getByLabelText('Nội dung bài đăng'), 'Đã về');
    await user.click(screen.getByRole('button', { name: 'Đăng bài' }));
    const dialog = within(await screen.findByRole('alertdialog'));
    expect(sent('POST marketing/drafts')).toEqual([]);
    await user.click(dialog.getByRole('button', { name: 'Đăng bài' }));
    expect(await screen.findByText(/nền tảng quảng cáo đang báo lỗi/)).toBeInTheDocument();
    expect(address()).toBe('/marketing/7');
    expect(sent('POST marketing/drafts')).toMatchObject([
      { name: 'Hàng mới', skus: ['MG-9'], mediaKeys: ['product:MG-9'], linkPath: '/san-pham/9', scheduledAt: null },
    ]);
  });

  it('clears the failed initial publish banner once saved or published later', async () => {
    let isPlatformUp = false;
    const { user } = openPage('/marketing/new', {
      'GET marketing/options': () => ({ body: OPTIONS }),
      'GET marketing/drafts/7': () => ({ body: draftOf({}, isPlatformUp ? { status: 'submitted' } : {}) }),
      'POST marketing/drafts': () => ({ status: 201, body: draftOf() }),
      'PUT marketing/drafts/7': () => ({ body: draftOf() }),
      'POST marketing/drafts/7/publish': () =>
        isPlatformUp ? { body: draftOf({}, { status: 'submitted' }) } : refusal(503, 'PLATFORM_ERROR'),
    });
    await user.type(await screen.findByLabelText(/^Tên chiến dịch/), 'Hàng mới');
    await user.type(screen.getByLabelText('Nội dung bài đăng'), 'Đã về');
    await user.click(screen.getByRole('button', { name: 'Đăng bài' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Đăng bài' }));
    expect(await screen.findByText(/nền tảng quảng cáo đang báo lỗi/)).toBeInTheDocument();
    isPlatformUp = true;
    await user.click(screen.getByRole('button', { name: 'Lưu bản nháp' }));
    expect(await screen.findByText('Đã lưu bản nháp.')).toBeInTheDocument();
    expect(screen.queryByText(/nền tảng quảng cáo đang báo lỗi/)).not.toBeInTheDocument();
  });

  it('costs money only after its own question', async () => {
    const paused = { status: 'submitted', campaignStatus: 'active', adStatus: 'paused' };
    const { sent, user } = openPage('/marketing/7', {
      'GET marketing/options': () => ({ body: OPTIONS }),
      'GET marketing/drafts/7': () => ({ body: draftOf({ channel: 'meta' }, paused) }),
      'POST marketing/drafts/7/activate': () => ({
        body: draftOf({ channel: 'meta' }, { ...paused, adStatus: 'active' }),
      }),
    });
    expect(await screen.findByLabelText(/^Tên chiến dịch/)).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Bật quảng cáo' }));
    const dialog = within(await screen.findByRole('alertdialog'));
    expect(dialog.getByText(/100\.000.*700\.000/)).toBeInTheDocument();
    expect(sent('POST marketing/drafts/7/activate')).toHaveLength(0);
    await user.click(dialog.getByRole('button', { name: 'Bật quảng cáo' }));
    expect(await screen.findByText('Đã bật quảng cáo.')).toBeInTheDocument();
    expect(sent('POST marketing/drafts/7/activate')).toHaveLength(1);
  });

  it('takes a text of the agent only when somebody chooses it', async () => {
    const SERVER = 'agent/server';
    const { sent, user } = openPage('/marketing/7', {
      'GET marketing/options': () => ({ body: OPTIONS }),
      'GET marketing/drafts/7': () => ({ body: draftOf() }),
      [`POST ${SERVER}/threads`]: () => ({ body: { thread_id: 'c1' } }),
      [`POST ${SERVER}/threads/c1/runs/wait`]: () => ({ body: { copy: { message: 'Bài do AI viết' } } }),
    });
    await user.click(await screen.findByRole('button', { name: 'Nhờ AI gợi ý' }));
    await user.type(screen.getByLabelText(/^Yêu cầu/), 'Hàng mới');
    await user.click(screen.getByRole('button', { name: 'Gợi ý' }));
    const suggestion = await screen.findByRole('region', { name: 'Gợi ý của AI' });
    expect(await within(suggestion).findByText('Bài do AI viết')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Dùng nội dung này' }));
    expect(screen.getByLabelText('Nội dung bài đăng')).toHaveValue('Bài do AI viết');
    expect(sent(`POST ${SERVER}/threads/c1/runs/wait`)).toMatchObject([
      { assistant_id: 'marketing_copy', input: { request: { channel: 'facebook', brief: 'Hàng mới', locale: 'vi' } } },
    ]);
  });

  it('follows the limits of its platform', () => {
    const now = Date.parse(AT);
    const google = {
      ...EMPTY_FORM,
      name: 'x',
      channel: 'google' as const,
      headlines: `a\nb\n${'c'.repeat(31)}`,
      descriptions: 'd\ne',
      keywords: 'k',
    };
    expect(errorsOf(google)).toEqual({ headlines: 'Dòng 3 dài quá 30 ký tự.' });
    expect(missingOf(google, now)).toEqual([]);
    expect(missingOf({ ...google, dailyBudgetVnd: 9_999 }, now)).toHaveLength(1);
    // 09:05 on the clock of the shop is five minutes from now, too soon for Facebook.
    expect(missingOf({ ...EMPTY_FORM, message: 'x', plannedAt: '2026-12-24T09:05' }, now)).toHaveLength(1);
    expect(missingOf({ ...EMPTY_FORM, message: 'x', plannedAt: '2026-12-24T09:15' }, now)).toEqual([]);
    expect(requestOf({ ...google, plannedAt: '2026-12-25T09:00' })).toMatchObject({
      startsAt: '2026-12-25T02:00:00.000Z',
      scheduledAt: null,
    });
  });
});

describe('the text on product photos', () => {
  const PHOTOS = ['/uploads/a.jpg', '/uploads/b.jpg'];
  const TEXT = { isEnabled: true, text: 'new {gia}', size: 'm', placements: [], priceText: '550k', photos: PHOTOS };
  const answers: Answers = {
    'GET products/9': () => ({ body: product({ id: 9, name: 'Freedom' }) }),
    'GET marketing/products/9/photo-text': () => ({ body: TEXT }),
    'POST marketing/products/9/photo-text/place': () => ({ body: { x: 0.5, y: 0.9 } }),
  };
  const label = () => screen.findByRole('button', { name: /^Chữ trên ảnh: kéo/ });

  it('is moved with the keys on one photo, and saved', async () => {
    const { sent, user } = openPage('/products/9/photo-text', {
      ...answers,
      'PUT marketing/products/9/photo-text': () => ({
        body: { ...TEXT, placements: [{ photoUrl: PHOTOS[0], x: 0.51, y: 0.9, scale: 1, angle: 0 }] },
      }),
    });
    expect(await label()).toHaveTextContent('new 550k');
    expect(screen.getByRole('button', { name: 'Lưu chữ trên ảnh' })).toBeDisabled();
    await waitFor(async () => {
      expect(await label()).toHaveStyle({ top: '90%' });
    });
    (await label()).focus();
    await user.keyboard('{ArrowRight}');
    // The saved picture is no longer the one on the screen.
    expect(screen.queryByRole('link', { name: 'Xem ảnh khi đăng' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lưu chữ trên ảnh' }));
    expect(await screen.findByText('Đã lưu chữ trên ảnh đăng.')).toBeInTheDocument();
    expect(sent('PUT marketing/products/9/photo-text')).toEqual([
      {
        isEnabled: true,
        text: 'new {gia}',
        size: 'm',
        placements: [{ photoUrl: PHOTOS[0], x: 0.51, y: 0.9, scale: 1, angle: 0 }],
      },
    ]);
    expect(screen.getByRole('link', { name: 'Xem ảnh khi đăng' })).toHaveAttribute(
      'href',
      '/api/v1/admin/marketing/products/9/posted-photo?photoUrl=%2Fuploads%2Fa.jpg',
    );
  });

  it('takes at most four lines, and one place for every photo', async () => {
    const { user } = openPage('/products/9/photo-text', answers);
    await label();
    const text = screen.getByRole('textbox', { name: /^Chữ trên ảnh/ });
    await user.type(text, '{Enter}a{Enter}b{Enter}c{Enter}d');
    expect(screen.getByText('Viết tối đa 4 dòng.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lưu chữ trên ảnh' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Dùng vị trí này cho mọi ảnh' }));
    await user.click(screen.getByRole('button', { name: 'Ảnh 2' }));
    expect(screen.getByText('Vị trí do bạn đặt cho ảnh này.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Đặt tự động' }));
    expect(screen.getByText(/^Vị trí tự động/)).toBeInTheDocument();
  });
});
