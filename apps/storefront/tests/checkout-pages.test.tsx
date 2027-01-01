import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CartPage from '@/app/[locale]/cart/page';
import { VoucherPicker } from '@/features/checkout/components/voucher-picker';
import { useSecondsLeft } from '@/features/payment/hooks/use-seconds-left';
import { SessionProvider } from '@/features/session/components/session-provider';
import { usePolling } from '@/hooks/use-polling';
import { PageTexts } from '@/i18n/page-texts';
import { orderOf, quoteOf, sessionOf } from './checkout-fixtures';
import { renderPage } from './render-page';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
const address = vi.hoisted(() => ({ search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(address.search) }));
vi.mock('@/i18n/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/cart',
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

const DELIVERY = {
  ...{ provinceCode: 'P29', provinceName: 'Thành phố Hồ Chí Minh', districtCode: '', districtName: '' },
  ...{ communeCode: 'P29C0101', communeName: 'Phường Bến Nghé', street: '1 Đường Thử' },
  ...{ latitude: null, longitude: null },
};
const HOME = {
  ...{ id: 3, label: 'Nhà', version: 1, delivery: DELIVERY },
  shipping: {
    ...{ recipientName: 'An Nguyễn', phone: '0900000001', address: '1 Đường Thử', ward: 'Phường Bến Nghé' },
    ...{ district: null, city: 'Thành phố Hồ Chí Minh', note: null },
  },
};
const CARRIER = {
  ...{ carrierId: 1, carrierName: 'GHN', shipmentFeeVnd: 32_000, insuranceFeeVnd: 5000, feeVnd: 37_000 },
  ...{ estimatedPickup: null, estimatedDelivery: '2 – 3 ngày' },
};
const OFFER = { feeVnd: 37_000, carrier: CARRIER, options: [CARRIER], source: 'superai', parcels: 1 };
const VOUCHERS = {
  ...{ ruleVersion: 'v1', rank: null, unpricedProductIds: [], options: [] },
  ...{ bestCode: 'MEMBER', bestFreeshipCode: 'SHIP30' },
};

const ME = 'GET /api/v1/auth/me';
const QUOTE = 'POST /api/v1/cart/quote';
const OPEN = 'POST /api/v1/checkout/sessions';
const PLACE = 'POST /api/v1/orders';
const GUEST = { [ME]: { body: { user: null } } };
const SIGNED_IN = { [ME]: { body: { user: ACCOUNT } } };
const CHECKOUT = {
  ...SIGNED_IN,
  'GET /api/v1/addresses': { body: [HOME] },
  'GET /api/v1/shipping/config': { body: { hasAreas: true, codLimitVnd: 50_000_000, mapStyleUrl: null } },
  'GET /api/v1/shipping/showroom': { body: { showroom: null } },
  'GET /api/v1/checkout/sessions': { body: [] },
  'POST /api/v1/cart/delivery': { body: OFFER },
  'POST /api/v1/vouchers/evaluate': { body: VOUCHERS },
  [QUOTE]: { body: quoteOf() },
};

const show = (page: ReactNode) => renderPage(<SessionProvider>{page}</SessionProvider>);
const props = (search: Record<string, string> = {}) => ({
  params: Promise.resolve({ locale: 'vi' }),
  searchParams: Promise.resolve(search),
});
const fillBag = (...items: readonly { readonly productId: number; readonly quantity: number }[]): void => {
  localStorage.setItem('cart', JSON.stringify(items));
};
/** The total of the server is there, and the order can be looked over before it is placed. */
const review = async (action: string): Promise<HTMLElement> => {
  await screen.findAllByText('907.000 ₫');
  const [button] = await screen.findAllByRole('button', { name: action });
  await waitFor(() => {
    expect(button).toBeEnabled();
  });
  fireEvent.click(button!);
  return screen.findByRole('dialog', { name: 'Xác nhận đặt hàng' });
};
const pay = async (): Promise<void> => {
  fireEvent.click(within(await review('Thanh toán')).getByRole('button', { name: 'Thanh toán bằng mã QR' }));
};

beforeEach(() => {
  router.push.mockReset();
  router.replace.mockReset();
  fillBag({ productId: 3, quantity: 2 });
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
  address.search = '';
});

describe('the bag', () => {
  it('says when nothing is in it', async () => {
    localStorage.clear();
    fakeVisitorApi(GUEST);
    show(await CartPage(props()));
    expect(await screen.findByText('Mô hình tiếp theo đang đợi bạn. Giỏ hàng hiện trống.')).toBeInTheDocument();
  });

  it('shows a guest the prices of the server and the way to sign in', async () => {
    const quote = quoteOf({ discountVnd: 0, voucherDiscountVnd: 0, shippingDiscountVnd: 0, totalVnd: 1_000_000 });
    const { callsOf } = fakeVisitorApi({ ...GUEST, [QUOTE]: { body: quote } });
    show(await CartPage(props()));

    expect(await screen.findAllByRole('link', { name: 'HG Aerial' })).not.toHaveLength(0);
    for (const link of screen.getAllByRole('link', { name: 'Đăng nhập để đặt hàng' }))
      expect(link).toHaveAttribute('href', '/auth/signin?redirect=%2Fcart');
    expect(callsOf(QUOTE)).toEqual([
      {
        ...{ items: [{ productId: 3, quantity: 2 }], couponCode: null, freeshipCode: null, shippingFeeVnd: 0 },
        isCourierDelivery: false,
      },
    ]);
  });

  it('writes the order out for the shop, copied by the Zalo link and by a button of its own', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator) as Navigator, { clipboard: { writeText } }));
    fakeVisitorApi(CHECKOUT);
    show(await CartPage(props()));

    await screen.findAllByText('907.000 ₫');
    const messageBody = await screen.findByText(/^Chào shop/);
    expect(messageBody).toBeVisible();
    const messageBox = messageBody.closest('.ch-cart-message');
    expect(messageBox).toHaveAttribute('data-folded', 'true');
    const toggle = screen.getByRole('button', { name: 'Xem thêm' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(messageBox).toHaveAttribute('data-folded', 'false');
    expect(screen.getByRole('button', { name: 'Thu gọn' })).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Thu gọn' }));
    expect(messageBox).toHaveAttribute('data-folded', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Chép tin nhắn' }));
    expect(await screen.findByText('Đã chép tin nhắn.')).toBeInTheDocument();
    const zalo = screen.getByRole('link', { name: 'Chép và mở Zalo' });
    fireEvent.click(zalo);
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(2);
    });
    const [text = ''] = writeText.mock.lastCall ?? [];
    for (const part of ['- HG Aerial × 2', 'MEMBER, SHIP30', '0900000001', '1 Đường Thử, Phường Bến Nghé'])
      expect(text).toContain(part);
    expect(text).not.toMatch(/Ghi chú|907\.000/);
    expect(zalo.getAttribute('href')).toMatch(/^https:\/\/zalo\.me\/\d+$/);
  });

  it('leaves the address open for a guest to fill in', async () => {
    fakeVisitorApi({ ...GUEST, [QUOTE]: { body: quoteOf() } });
    show(await CartPage(props()));
    const message = await screen.findByText(/^Chào shop/);
    expect(message).toHaveTextContent('HG Aerial × 2');
    expect(message.textContent).toMatch(/\nĐịa chỉ: $/);
    expect(message).not.toHaveTextContent(/Tổng|Người nhận/);
  });

  it('does not fold a short Zalo message', async () => {
    fakeVisitorApi({
      ...GUEST,
      [QUOTE]: { body: quoteOf({ couponCode: null, freeshipCode: null }) },
    });
    show(await CartPage(props()));
    const message = await screen.findByText(/^Chào shop/);
    expect(message.closest('.ch-cart-message')).toHaveAttribute('data-folded', 'false');
    expect(screen.queryByRole('button', { name: 'Xem thêm' })).not.toBeInTheDocument();
  });

  it('hides the order message while the quote refreshes and after a refresh fails, offering only the plain Zalo link', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator) as Navigator, { clipboard: { writeText } }));
    const [baseLine] = quoteOf().lines;
    let shouldFail = false;
    fakeVisitorApi({
      ...CHECKOUT,
      [QUOTE]: (body) => {
        if (shouldFail) return refusal(500, 'SERVER_ERROR');
        const { items } = body as { items: readonly { readonly quantity: number }[] };
        const quantity = items[0]?.quantity ?? 2;
        return {
          body: quoteOf({
            lines: [{ ...baseLine!, quantity, lineTotalVnd: quantity * 500_000 }],
            itemCount: quantity,
          }),
        };
      },
    });
    show(await CartPage(props()));

    await screen.findByText(/^Chào shop/);
    expect(screen.getByRole('link', { name: 'Chép và mở Zalo' })).toBeInTheDocument();

    shouldFail = true;
    fireEvent.click(screen.getByRole('button', { name: 'Giảm số lượng HG Aerial' }));
    expect(screen.queryByText(/^Chào shop/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Chép tin nhắn' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Zalo' }));
    expect(writeText).not.toHaveBeenCalled();

    const retry = await screen.findByRole('button', { name: 'Thử lại' });
    expect(screen.queryByText(/^Chào shop/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Chép tin nhắn' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Zalo' }));
    expect(writeText).not.toHaveBeenCalled();

    shouldFail = false;
    fireEvent.click(retry);
    const updatedMessage = await screen.findByText(/^Chào shop/);
    expect(updatedMessage).toHaveTextContent('HG Aerial × 1');
    fireEvent.click(screen.getByRole('button', { name: 'Chép tin nhắn' }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('- HG Aerial × 1'));
    });
  });

  it('starts with the code of the link that led here', async () => {
    address.search = 'coupon=SALE10';
    const { callsOf } = fakeVisitorApi(CHECKOUT);
    show(await CartPage(props()));

    await waitFor(() => {
      expect(callsOf(QUOTE).at(-1)).toMatchObject({ couponCode: 'SALE10' });
    });
    expect(callsOf('POST /api/v1/vouchers/evaluate').at(-1)).toMatchObject({ codes: ['SALE10'] });
  });

  it('goes on with the best code when the chosen one stopped fitting', async () => {
    address.search = 'freeship=SHIP50';
    const refused = {
      ...{ code: 'SHIP50', benefitType: 'freeship', title: 'Freeship 50K', refusal: 'MINIMUM_ORDER' },
      ...{ missingVnd: 1_000_000, discountVnd: 0, expiresAt: '2030-01-01T00:00:00.000Z' },
    };
    const { callsOf } = fakeVisitorApi({
      ...CHECKOUT,
      'POST /api/v1/vouchers/evaluate': { body: { ...VOUCHERS, options: [refused] } },
      [QUOTE]: (body) =>
        (body as { freeshipCode: string | null }).freeshipCode === 'SHIP50'
          ? refusal(400, 'MINIMUM_ORDER')
          : { body: quoteOf() },
    });
    show(await CartPage(props()));
    await waitFor(() => {
      expect(callsOf(QUOTE).at(-1)).toMatchObject({ freeshipCode: 'SHIP30', shippingFeeVnd: 37_000 });
    });
    expect(await screen.findAllByText('907.000 ₫')).not.toHaveLength(0);
  });

  it('asks who is signed in again when the customer comes back from another tab', async () => {
    let user: typeof ACCOUNT | null = ACCOUNT;
    fakeVisitorApi({ ...CHECKOUT, [ME]: () => ({ body: { user } }) });
    show(await CartPage(props()));
    await screen.findAllByText('907.000 ₫');
    user = null;
    fireEvent(document, new Event('visibilitychange'));
    expect(await screen.findAllByRole('link', { name: 'Đăng nhập để đặt hàng' })).not.toHaveLength(0);
  });

  it('keeps what cannot be bought out of the order until the customer decides', async () => {
    const [line] = quoteOf().lines;
    const lines = [{ ...line!, status: 'INSUFFICIENT_STOCK' as const, availableStock: 1, lineTotalVnd: 0 }];
    fakeVisitorApi({ ...CHECKOUT, [QUOTE]: { body: quoteOf({ lines, hasIssues: true }) } });
    show(await CartPage(props()));

    const reduce = await screen.findByRole('button', { name: 'Giảm còn 1' });
    for (const button of screen.getAllByRole('button', { name: 'Thanh toán' })) expect(button).toBeDisabled();
    fireEvent.click(reduce);
    expect(JSON.parse(localStorage.getItem('cart') ?? '')).toEqual([{ productId: 3, quantity: 1 }]);
  });

  it('shows an error with retry when the bag quote fails', async () => {
    let isFailed = true;
    fakeVisitorApi({
      ...CHECKOUT,
      [QUOTE]: () => (isFailed ? refusal(500, 'SERVER_ERROR') : { body: quoteOf() }),
    });
    show(await CartPage(props()));

    const retry = await screen.findByRole('button', { name: 'Thử lại' });
    isFailed = false;
    fireEvent.click(retry);
    expect(await screen.findAllByText('907.000 ₫')).not.toHaveLength(0);
  });

  it('shows a delivery fee error with retry when quoting shipping fails', async () => {
    let isFailed = true;
    fakeVisitorApi({
      ...CHECKOUT,
      'POST /api/v1/cart/delivery': () => (isFailed ? refusal(503, 'CARRIER_UNAVAILABLE') : { body: OFFER }),
    });
    show(await CartPage(props()));

    expect(await screen.findByText('Chưa tính được phí vận chuyển. Vui lòng thử lại.')).toBeInTheDocument();
    expect(screen.queryByText('Chọn địa chỉ để xem phí vận chuyển')).not.toBeInTheDocument();
    isFailed = false;
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('GHN')).toBeInTheDocument();
  });

  it('shows an error with retry and a new-address option when saved addresses fail to load', async () => {
    sessionStorage.clear();
    let isFailed = true;
    fakeVisitorApi({
      ...CHECKOUT,
      'GET /api/v1/addresses': () => (isFailed ? refusal(500, 'SERVER_ERROR') : { body: [HOME] }),
      'GET /api/v1/shipping/provinces': { body: [{ code: 'P29', name: 'Thành phố Hồ Chí Minh' }] },
      'GET /api/v1/shipping/communes': { body: [{ code: 'P29C0101', name: 'Phường Bến Nghé' }] },
    });
    show(await CartPage(props()));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Không tải được địa chỉ đã lưu.');
    expect(screen.queryByText('Địa chỉ nhận hàng mới')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Số nhà, tên đường/)).not.toBeInTheDocument();

    fireEvent.click(within(alert).getByRole('button', { name: 'Thêm địa chỉ mới' }));
    expect(await screen.findByText('Địa chỉ nhận hàng mới')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Số nhà, tên đường/)).toBeInTheDocument();

    isFailed = false;
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('button', { name: 'Thay đổi' })).toBeInTheDocument();
    expect(screen.getByText('An Nguyễn')).toBeInTheDocument();
  });

  it('shows nothing for gifts when the quote returns none', async () => {
    fakeVisitorApi(CHECKOUT);
    show(await CartPage(props()));
    await screen.findAllByText('907.000 ₫');
    expect(screen.queryByRole('region', { name: 'Quà tặng kèm' })).not.toBeInTheDocument();
  });

  it('hides old gifts and blocks confirmation when the smaller bag cannot be quoted', async () => {
    const gifts = [{ giftId: 1, name: 'Sticker Bandai', imageUrl: null, quantity: 1 }];
    let isFailed = false;
    fakeVisitorApi({
      ...CHECKOUT,
      [QUOTE]: () => (isFailed ? refusal(500, 'SERVER_ERROR') : { body: quoteOf({ gifts }) }),
    });
    show(await CartPage(props()));
    await screen.findAllByText('907.000 ₫');
    const actions = screen.getAllByRole('button', { name: 'Thanh toán' });
    await waitFor(() => {
      expect(actions[0]).toBeEnabled();
    });

    isFailed = true;
    fireEvent.click(screen.getByRole('button', { name: 'Giảm số lượng HG Aerial' }));
    expect(screen.getByText('Sticker Bandai')).toBeInTheDocument();
    await screen.findByRole('button', { name: 'Thử lại' });
    expect(screen.queryByText('Sticker Bandai')).not.toBeInTheDocument();
    for (const action of actions) expect(action).toBeDisabled();
  });

  it('shows server gifts under the goods without controls, links or counting them, updates on requote, and shows them in confirm summary', async () => {
    const initialGifts = [
      { giftId: 1, name: 'Móc khóa Gundam', imageUrl: '/uploads/keychain.webp', quantity: 2 },
      { giftId: 2, name: 'Sticker Bandai', imageUrl: null, quantity: 1 },
    ];
    const updatedGifts = [{ giftId: 1, name: 'Móc khóa Gundam', imageUrl: '/uploads/keychain.webp', quantity: 3 }];
    const [baseLine] = quoteOf().lines;
    fakeVisitorApi({
      ...CHECKOUT,
      [QUOTE]: (body) => {
        const { items } = body as { items: readonly { readonly quantity: number }[] };
        const qty = items[0]?.quantity ?? 2;
        return {
          body: quoteOf({
            lines: [{ ...baseLine!, quantity: qty, lineTotalVnd: qty * 500_000 }],
            itemCount: qty,
            gifts: qty > 2 ? updatedGifts : initialGifts,
          }),
        };
      },
    });
    show(await CartPage(props()));

    const giftRegion = await screen.findByRole('region', { name: 'Quà tặng kèm' });
    expect(within(giftRegion).getByText('Móc khóa Gundam')).toBeInTheDocument();
    expect(within(giftRegion).getByText('× 2')).toBeInTheDocument();
    expect(within(giftRegion).getByRole('img', { name: 'Móc khóa Gundam' })).toBeInTheDocument();
    expect(within(giftRegion).getByText('Sticker Bandai')).toBeInTheDocument();
    expect(within(giftRegion).getByText('× 1')).toBeInTheDocument();
    expect(within(giftRegion).getAllByText('Miễn phí')).toHaveLength(2);
    expect(giftRegion.querySelectorAll('.included-gift-thumb.is-fallback svg')).toHaveLength(1);
    expect(within(giftRegion).queryAllByRole('button')).toEqual([]);
    expect(within(giftRegion).queryAllByRole('link')).toEqual([]);

    // Gifts are not counted in item counts or totals.
    expect(screen.getAllByText('2 mô hình')).toHaveLength(2);
    await screen.findAllByText('907.000 ₫');

    // Confirm modal shows compact gifts and does not count them in item count.
    const dialog = await review('Thanh toán');
    const dialogGifts = within(dialog).getByRole('region', { name: 'Quà tặng kèm' });
    expect(within(dialogGifts).getByText('Móc khóa Gundam')).toBeInTheDocument();
    expect(within(dialogGifts).getByText('× 2')).toBeInTheDocument();
    expect(within(dialog).getByText('2 mô hình')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }));

    // When the quote changes, the gifts list follows without disappearing in between.
    fireEvent.click(screen.getByRole('button', { name: 'Tăng số lượng HG Aerial' }));
    expect(screen.getByRole('region', { name: 'Quà tặng kèm' })).toBeInTheDocument();
    await waitFor(() => {
      const updatedRegion = screen.getByRole('region', { name: 'Quà tặng kèm' });
      expect(within(updatedRegion).getByText('× 3')).toBeInTheDocument();
      expect(within(updatedRegion).queryByText('Sticker Bandai')).not.toBeInTheDocument();
    });
  });
});

describe('the checkout', () => {
  it('sends what the customer saw and shows the QR code with the amounts of the server', async () => {
    const { callsOf } = fakeVisitorApi({ ...CHECKOUT, [OPEN]: { status: 201, body: sessionOf() } });
    show(await CartPage(props()));
    await pay();

    const dialog = await screen.findByRole('dialog', { name: 'Quét mã QR để thanh toán' });
    expect(within(dialog).getByTitle('Mã VietQR thanh toán')).toBeInTheDocument();
    for (const text of ['907.000 ₫', '817.000 ₫', 'MUC8'])
      expect(within(dialog).getAllByText(text)).not.toHaveLength(0);
    expect(within(dialog).getByRole('img', { name: 'ACB' })).toBeInTheDocument();
    expect(callsOf(QUOTE).at(-1)).toMatchObject({
      couponCode: 'MEMBER',
      freeshipCode: 'SHIP30',
      shippingFeeVnd: 37_000,
    });
    expect(callsOf(OPEN)).toEqual([
      expect.objectContaining({
        ...{ items: [{ productId: 3, quantity: 2 }], quoteId: 'made-up-quote', expectedTotalVnd: 907_000 },
        ...{ couponCode: 'MEMBER', freeshipCode: 'SHIP30', paymentPlan: 'deposit', locale: 'vi' },
        ...{ fulfillmentMethod: 'COURIER_COD', deliveryAddress: DELIVERY, meeting: null },
      }),
    ]);
  });

  it('empties the bag and goes to the order once it is paid', async () => {
    fakeVisitorApi({ ...CHECKOUT, [OPEN]: { status: 201, body: sessionOf({ status: 'COMPLETED', orderId: 21 }) } });
    show(await CartPage(props()));
    await pay();
    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith('/thank-you?orderId=21');
    });
    expect(localStorage.getItem('cart')).toBe('[]');
  });

  it('keeps what another tab put into the bag while the customer paid', async () => {
    fakeVisitorApi({
      ...CHECKOUT,
      [OPEN]: () => {
        fillBag({ productId: 3, quantity: 2 }, { productId: 5, quantity: 1 });
        return { status: 201, body: sessionOf({ status: 'COMPLETED', orderId: 21 }) };
      },
      'GET /api/v1/orders/21': { body: orderOf() },
    });
    show(await CartPage(props()));
    await pay();
    await waitFor(() => {
      expect(JSON.parse(localStorage.getItem('cart') ?? '')).toEqual([{ productId: 5, quantity: 1 }]);
    });
  });

  it('says why the server refuses, asks for the prices again and sends the same request again', async () => {
    const { callsOf } = fakeVisitorApi({ ...CHECKOUT, [OPEN]: refusal(409, 'PRICE_CHANGED') });
    show(await CartPage(props()));
    await pay();
    expect(await screen.findByText(/^Giá vừa thay đổi/)).toBeInTheDocument();
    await waitFor(() => {
      expect(callsOf(QUOTE).length).toBeGreaterThan(1);
    });
    await pay();
    await waitFor(() => {
      expect(callsOf(OPEN)).toHaveLength(2);
    });
    const [first, second] = callsOf(OPEN) as readonly { readonly requestKey: string }[];
    expect(second?.requestKey).toBe(first?.requestKey);
  });

  it('reuses the transfer order key after a lost response and a reload', async () => {
    const { callsOf } = fakeVisitorApi({
      ...CHECKOUT,
      [QUOTE]: { body: quoteOf({ isOnlinePayment: false }) },
      [PLACE]: refusal(503, 'SERVER_ERROR'),
    });
    for (const attempt of [1, 2]) {
      const page = show(await CartPage(props()));
      fireEvent.click(within(await review('Kiểm tra đơn hàng')).getByRole('button', { name: 'Đặt hàng' }));
      await waitFor(() => {
        expect(callsOf(PLACE)).toHaveLength(attempt);
      });
      page.unmount();
    }
    const [first, second] = callsOf(PLACE) as readonly { readonly requestKey: string }[];
    expect(first?.requestKey).toBeTruthy();
    expect(second?.requestKey).toBe(first?.requestKey);
  });

  it('says what to transfer first, and places the order at once while online payment is off', async () => {
    const quote = { body: quoteOf({ isOnlinePayment: false }) };
    const { callsOf } = fakeVisitorApi({
      ...CHECKOUT,
      [QUOTE]: quote,
      [PLACE]: { status: 201, body: { orderId: 30 } },
    });
    show(await CartPage(props()));
    expect(await screen.findByRole('radio', { name: /^Đặt cọc · 90\.000\s₫/ })).toBeChecked();
    fireEvent.click(within(await review('Kiểm tra đơn hàng')).getByRole('button', { name: 'Đặt hàng' }));
    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith('/thank-you?orderId=30');
    });
    expect(callsOf(OPEN)).toEqual([]);
    expect(callsOf(QUOTE).at(-1)).toMatchObject({ isCourierDelivery: true });
  });

  it('says so when no QR can be opened, and places nothing', async () => {
    const { callsOf } = fakeVisitorApi({ ...CHECKOUT, [OPEN]: refusal(503, 'PAYMENT_UNAVAILABLE') });
    show(await CartPage(props()));
    await pay();
    expect(await screen.findByText(/^Chưa mở được thanh toán/)).toBeInTheDocument();
    expect(callsOf(PLACE)).toEqual([]);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('gives who paid too little a way back to the bag for a new code', async () => {
    const short = sessionOf({ underpaid: { expectedVnd: 90_000, reference: 'PAYOS-1' } });
    const { callsOf } = fakeVisitorApi({
      ...{ ...CHECKOUT, 'GET /api/v1/checkout/sessions': { body: [short] } },
      'POST /api/v1/checkout/sessions/8/cancel': { body: sessionOf({ status: 'CANCELLED' }) },
    });
    show(await CartPage(props()));
    await screen.findByText(/^Cần thanh toán/);
    fireEvent.click(screen.getAllByRole('button', { name: 'Tiếp tục thanh toán' })[0]!);
    fireEvent.click(await screen.findByRole('button', { name: 'Về giỏ hàng để tạo mã mới' }));
    await waitFor(() => {
      expect(callsOf('POST /api/v1/checkout/sessions/8/cancel')).toHaveLength(1);
      expect(router.push).toHaveBeenCalledWith('/cart');
    });
    expect(screen.queryByText('Phiên thanh toán MUC8')).not.toBeInTheDocument();
  });

  it('says that who comes to the shop pays the rest there', async () => {
    const visit = sessionOf({ isPickup: true, carrierName: null, shippingFeeVnd: 0, shippingDiscountVnd: 0 });
    fakeVisitorApi({ ...CHECKOUT, 'GET /api/v1/checkout/sessions': { body: [visit] } });
    show(await CartPage(props()));
    await screen.findByText(/^Cần thanh toán/);
    fireEvent.click(screen.getAllByRole('button', { name: 'Tiếp tục thanh toán' })[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Quét mã QR để thanh toán' });
    expect(await within(dialog).findByText('Trả tại cửa hàng')).toBeInTheDocument();
    expect(dialog).not.toHaveTextContent(/shipper|vận chuyển/i);
  });

  it('keeps a payment that waits above the bag, until the customer gives it up', async () => {
    const { callsOf } = fakeVisitorApi({
      ...{ ...CHECKOUT, 'GET /api/v1/checkout/sessions': { body: [sessionOf()] } },
      'POST /api/v1/checkout/sessions/8/cancel': { body: sessionOf({ status: 'CANCELLED' }) },
    });
    show(await CartPage(props()));
    expect(await screen.findByText(/^Cần thanh toán 90\.000 ₫ \/ tổng 907\.000 ₫/)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Tiếp tục thanh toán' })[0]!);
    const dialog = within(await screen.findByRole('dialog', { name: 'Quét mã QR để thanh toán' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Hủy thanh toán' }));
    expect(callsOf('POST /api/v1/checkout/sessions/8/cancel')).toEqual([]);
    expect(dialog.getByText('Hủy thanh toán này?')).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Hủy thanh toán' }));
    await waitFor(() => {
      expect(callsOf('POST /api/v1/checkout/sessions/8/cancel')).toHaveLength(1);
      expect(screen.queryByText('Phiên thanh toán MUC8')).not.toBeInTheDocument();
    });
  });

  it('confirms and guards against double-cancelling from the pending bar above the bag', async () => {
    const cancelRoute = 'POST /api/v1/checkout/sessions/8/cancel';
    const { callsOf } = fakeVisitorApi({
      ...{ ...CHECKOUT, 'GET /api/v1/checkout/sessions': { body: [sessionOf()] } },
      [cancelRoute]: { body: sessionOf({ status: 'CANCELLED' }) },
    });
    show(await CartPage(props()));

    const cancel = await screen.findByRole('button', { name: 'Hủy thanh toán' });
    fireEvent.click(cancel);
    expect(callsOf(cancelRoute)).toEqual([]);
    expect(screen.getByText('Hủy thanh toán này?')).toBeInTheDocument();

    const confirm = screen.getByRole('button', { name: 'Hủy thanh toán' });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => {
      expect(callsOf(cancelRoute)).toHaveLength(1);
      expect(screen.queryByText('Phiên thanh toán MUC8')).not.toBeInTheDocument();
    });
  });
});

describe('the contact of a new customer', () => {
  const KEEP = 'POST /api/v1/users/me/checkout-contact';

  it('is kept from the checkout, before any order', async () => {
    const newcomer = { ...ACCOUNT, phone: null, address: null };
    const { callsOf } = fakeVisitorApi({
      ...CHECKOUT,
      [ME]: { body: { user: newcomer } },
      [KEEP]: { body: { saved: ['phone', 'address'] } },
    });
    show(await CartPage(props()));
    await waitFor(() => {
      expect(callsOf(KEEP)).toEqual([
        expect.objectContaining({
          phone: HOME.shipping.phone,
          street: HOME.shipping.address,
          city: HOME.shipping.city,
        }),
      ]);
    });
  });

  it('is left alone when the account has both', async () => {
    const { callsOf } = fakeVisitorApi(CHECKOUT);
    show(await CartPage(props()));
    await screen.findAllByText('907.000 ₫');
    await new Promise((resolve) => {
      setTimeout(resolve, 1200);
    });
    expect(callsOf(KEEP)).toEqual([]);
  });

  it('names the VoucherPicker tablist and formats freeship stubs without rounding by locale', () => {
    const baseOption = {
      ...{ benefitType: 'freeship' as const, source: 'admin' as const, description: null, discountPercent: 0 },
      ...{ fixedAmountVnd: 0, maxDiscountVnd: null, minOrderVnd: 0, cartType: 'any' as const, minTier: null },
      ...{ isPersonal: false, usesLeft: null, isClaimRequired: false, onlyProducts: null, excludedProducts: null },
      ...{ rankRefusal: null, discountVnd: 0, rankDiscountVnd: 0, refusal: null, missingVnd: 0 },
      ...{ startsAt: '2026-01-01T00:00:00.000Z', expiresAt: '2030-01-01T00:00:00.000Z' },
    };
    const options = [
      { ...baseOption, id: 1, code: 'SHIP125M', title: 'Free ship 1.25M', maxShippingVnd: 1_250_000 },
      { ...baseOption, id: 2, code: 'SHIP455K', title: 'Free ship 45.5K', maxShippingVnd: 45_500 },
    ];
    const { unmount } = renderPage(
      <PageTexts locale="en" namespaces={['voucherPicker', 'voucherReasons', 'voucherTerms', 'tiers']}>
        <VoucherPicker
          initialTab="freeship"
          options={options}
          best={{ discount: null, freeship: 'SHIP125M' }}
          selected={{ discount: null, freeship: null }}
          reasonOf={() => null}
          onClose={vi.fn()}
          onConfirm={vi.fn()}
          onLookup={() => Promise.resolve(null)}
        />
      </PageTexts>,
      'en',
    );
    expect(screen.getByRole('tablist', { name: 'Choose vouchers' })).toBeInTheDocument();
    expect(screen.getByText('1.25M')).toBeInTheDocument();
    expect(screen.getByText('45.5K')).toBeInTheDocument();
    expect(screen.queryByText(/TR/)).toBeNull();
    unmount();

    renderPage(
      <PageTexts locale="vi" namespaces={['voucherPicker', 'voucherReasons', 'voucherTerms', 'tiers']}>
        <VoucherPicker
          initialTab="freeship"
          options={options}
          best={{ discount: null, freeship: 'SHIP125M' }}
          selected={{ discount: null, freeship: null }}
          reasonOf={() => null}
          onClose={vi.fn()}
          onConfirm={vi.fn()}
          onLookup={() => Promise.resolve(null)}
        />
      </PageTexts>,
      'vi',
    );
    expect(screen.getByText('1,25TR')).toBeInTheDocument();
    expect(screen.getByText('45,5K')).toBeInTheDocument();
  });
});

describe('checkout request concurrency and hidden-tab timers', () => {
  const setVisibility = (state: DocumentVisibilityState): void => {
    Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
    fireEvent(document, new Event('visibilitychange'));
  };

  afterEach(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    vi.useRealTimers();
  });

  it('loads the remembered checkout session and the open sessions list concurrently', async () => {
    localStorage.setItem('model-universe.checkout-session.v2', '8');
    let releaseRemembered: (() => void) | undefined;
    const rememberedGate = new Promise<void>((resolve) => {
      releaseRemembered = resolve;
    });
    const started: string[] = [];

    const api = fakeVisitorApi({
      ...CHECKOUT,
      'GET /api/v1/checkout/sessions/8': { body: sessionOf() },
      'GET /api/v1/checkout/sessions': () => {
        started.push('sessions-list');
        return { body: [sessionOf()] };
      },
    });
    const baseFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (target: Request | string, init?: RequestInit): Promise<Response> => {
      const url = typeof target === 'string' ? target : target.url;
      if (url.endsWith('/api/v1/checkout/sessions/8')) {
        started.push('session-8');
        await rememberedGate;
      }
      return baseFetch(target, init);
    });
    show(await CartPage(props()));

    await waitFor(() => {
      expect(started).toContain('session-8');
      expect(started).toContain('sessions-list');
    });
    releaseRemembered?.();
    expect(await screen.findByText('Phiên thanh toán MUC8')).toBeInTheDocument();
    expect(api.callsOf('GET /api/v1/checkout/sessions')).toHaveLength(1);
  });

  it('pauses usePolling while hidden and polls immediately when visible again', async () => {
    vi.useFakeTimers();
    const ask = vi.fn(() => Promise.resolve());
    const PollingHarness = () => {
      usePolling(ask, 3000, true);
      return null;
    };
    renderPage(<PollingHarness />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(ask).toHaveBeenCalledTimes(1);

    setVisibility('hidden');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(12_000);
    });
    expect(ask).toHaveBeenCalledTimes(1);

    setVisibility('visible');
    expect(ask).toHaveBeenCalledTimes(2);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(ask).toHaveBeenCalledTimes(3);
  });

  it('pauses useSecondsLeft while hidden, syncs on return, and stops ticking at zero', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-30T00:00:00.000Z'));
    const expiresAt = '2026-12-30T00:00:10.000Z';
    const clearSpy = vi.spyOn(globalThis, 'clearInterval');
    const SecondsHarness = () => {
      const left = useSecondsLeft(expiresAt, '2026-12-30T00:00:00.000Z');
      return <output>{left ?? 'none'}</output>;
    };
    renderPage(<SecondsHarness />);
    expect(screen.getByRole('status')).toHaveTextContent('10');

    setVisibility('hidden');
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(screen.getByRole('status')).toHaveTextContent('10');

    setVisibility('visible');
    expect(screen.getByRole('status')).toHaveTextContent('4');

    const clearsBeforeExpiry = clearSpy.mock.calls.length;
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(screen.getByRole('status')).toHaveTextContent('0');
    expect(clearSpy.mock.calls.length).toBeGreaterThan(clearsBeforeExpiry);
  });
});
