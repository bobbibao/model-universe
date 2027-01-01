import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AssistantPage from '@/app/[locale]/assistant/page';
import { AskAbout } from '@/features/assistant/components/ask-about';
import { AssistantWindow } from '@/features/assistant/components/assistant-window';
import { AssistantProvider } from '@/features/assistant/components/assistant-provider';
import { AssistantLauncher } from '@/features/assistant/components/assistant-launcher';
import { SavedProductsProvider } from '@/features/saved/components/saved-products';
import { SessionProvider } from '@/features/session/components/session-provider';
import { orderOf } from './checkout-fixtures';
import { RX_78 } from './fake-shop-api';
import { renderPage } from './render-page';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

const router = vi.hoisted(() => ({ push: vi.fn() }));
const page = vi.hoisted(() => ({ path: '/assistant', search: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(page.search) }));
vi.mock('@/i18n/navigation', () => ({
  usePathname: () => page.path,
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

const CHAT = 'POST /api/v1/assistant/chat';
const GUEST = { 'GET /api/v1/auth/me': { body: { user: null } } };
const MEMBER = {
  'GET /api/v1/auth/me': { body: { user: ACCOUNT } },
  'GET /api/v1/wishlist': { body: [] },
  'GET /api/v1/restocks': { body: [] },
};

const bytesOf = (events: readonly object[]): Uint8Array =>
  new TextEncoder().encode(events.map((event) => `${JSON.stringify(event)}\n`).join(''));

/** An answer the test sends piece by piece. */
const openAnswer = () => {
  let controller: ReadableStreamDefaultController<Uint8Array> | undefined;
  const stream = new ReadableStream<Uint8Array>({
    start: (opened) => {
      controller = opened;
    },
  });
  const sendBytes = (bytes: Uint8Array): Promise<void> =>
    act(async () => {
      controller?.enqueue(bytes);
      await Promise.resolve();
    });
  return {
    stream,
    sendBytes,
    send: (...events: readonly object[]) => sendBytes(bytesOf(events)),
  };
};
/** An answer that came as a whole. */
const lines = (...events: readonly object[]) => ({
  stream: new ReadableStream<Uint8Array>({
    start: (controller) => {
      controller.enqueue(bytesOf(events));
      controller.close();
    },
  }),
});
const replyOf = (values: object = {}) => ({
  ...{ type: 'reply', answer: 'Chào bạn.', products: [], sources: [], actions: [] },
  ...values,
});

const wrap = (children: ReactNode) => (
  <SessionProvider>
    <SavedProductsProvider>
      <AssistantProvider>{children}</AssistantProvider>
    </SavedProductsProvider>
  </SessionProvider>
);
const open = async (answers: Parameters<typeof fakeVisitorApi>[0]) => {
  const api = fakeVisitorApi(answers);
  renderPage(wrap(await AssistantPage({ params: Promise.resolve({ locale: 'vi' }) })));
  await screen.findByText('Mình giúp gì được cho bạn?');
  return api;
};
const question = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Tin nhắn cho trợ lý' });
const ask = (text: string): void => {
  fireEvent.change(question(), { target: { value: text } });
  fireEvent.keyDown(question(), { key: 'Enter' });
};
const openAction = async (action: object, answers: Parameters<typeof fakeVisitorApi>[0] = MEMBER) => {
  const api = await open({ ...answers, [CHAT]: () => lines(replyOf({ actions: [action] })) });
  ask('Giúp tôi');
  await screen.findByText('Chào bạn.');
  return api;
};
const press = (name: string | RegExp): void => {
  fireEvent.click(screen.getByRole('button', { name }));
};
const inBag = (): unknown => JSON.parse(localStorage.getItem('cart') ?? '[]');

beforeEach(() => {
  vi.stubEnv('SHOP_HAS_ASSISTANT', 'true');
  page.path = '/assistant';
  router.push.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

describe('a conversation with the assistant', () => {
  it('shows the answer while it is written, and the reply in its place', async () => {
    localStorage.setItem('cart', JSON.stringify([{ productId: 4, quantity: 2 }]));
    const answer = openAnswer();
    const { callsOf } = await open({ ...GUEST, [CHAT]: { stream: answer.stream } });
    ask('  MG dưới 1 triệu?  ');

    expect(await screen.findByText('Đang tìm thông tin phù hợp…')).toBeInTheDocument();
    expect(question()).toHaveValue('');
    expect(callsOf(CHAT)).toEqual([
      {
        ...{ message: 'MG dưới 1 triệu?', locale: 'vi', history: [], path: '/assistant' },
        cart: [{ productId: 4, quantity: 2 }],
      },
    ]);

    await answer.send(
      { type: 'progress', step: 'read', kind: 'search_products' },
      { type: 'progress', step: 'analyzing' },
      { type: 'products', products: [RX_78] },
    );
    expect(await screen.findByText('Đang đối chiếu thông tin vừa tìm…')).toBeInTheDocument();
    expect(within(screen.getByRole('status')).getByText('Tìm mô hình phù hợp')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /MG RX-78-2/ })).toHaveAttribute('href', '/san-pham/mg-rx-78-2-new');

    // The network cuts where it likes, also inside of a letter.
    const cut = new TextEncoder().encode(`${JSON.stringify({ type: 'answer', delta: 'Mẫu này rẻ' })}\n`);
    await answer.sendBytes(cut.slice(0, 29));
    await answer.sendBytes(cut.slice(29));
    expect(await screen.findByText('Mẫu này rẻ')).toBeInTheDocument();

    await answer.send({ type: 'restart' }, { type: 'answer', delta: 'Mẫu khác' });
    expect(await screen.findByText('Mẫu khác')).toBeInTheDocument();
    expect(screen.queryByText('Mẫu này rẻ')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /MG RX-78-2/ })).not.toBeInTheDocument();

    const sources = [{ label: 'MG RX-78-2', path: '/shop/product/10' }];
    await answer.send(
      replyOf({ answer: 'Bạn xem **MG RX-78-2** nhé.\n*   Còn hàng\n- **Mới**', products: [RX_78], sources }),
    );
    expect(await screen.findByText('Nguồn trong cửa hàng · 1')).toBeInTheDocument();
    expect(screen.queryByText('Mẫu khác')).not.toBeInTheDocument();
    expect(screen.getByText('• Còn hàng')).toBeInTheDocument();
    expect(screen.getByText('Mới').tagName).toBe('STRONG');
    expect(screen.queryByText(/…$/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'MG RX-78-2 ↗' })).toHaveAttribute('href', '/shop/product/10');

    press('Hỏi về mô hình này');
    expect(question()).toHaveValue('Tư vấn giúp tôi mô hình #10 (MG RX-78-2) dựa trên thông tin cửa hàng.');
    press('Thêm vào giỏ');
    await waitFor(() => {
      expect(callsOf(CHAT)[1]).toMatchObject({ message: 'Đề xuất thêm 1 mô hình #10 (MG RX-78-2) vào giỏ của tôi.' });
    });
    expect(inBag()).toEqual([{ productId: 4, quantity: 2 }]);
  });

  it('remembers what was said, and forgets it on request', async () => {
    const { callsOf } = await open({ ...GUEST, [CHAT]: () => lines(replyOf()) });
    press('Hỗ trợ đơn hàng');
    expect(question()).toHaveValue('Giúp tôi kiểm tra đơn hàng của tôi và các thao tác có thể thực hiện.');
    ask('Xin chào');
    await screen.findByText('Chào bạn.');
    ask('Còn hàng không?');
    await waitFor(() => {
      expect(screen.getAllByText('Chào bạn.')).toHaveLength(2);
    });
    expect(callsOf(CHAT)[1]).toMatchObject({
      history: [
        { role: 'user', text: 'Xin chào' },
        { role: 'assistant', text: 'Chào bạn.' },
      ],
    });
    press('Chat mới');
    press('Giữ lại');
    expect(screen.getAllByText('Chào bạn.')).toHaveLength(2);
    press('Chat mới');
    press('Xóa chat');
    expect(screen.getByText('Mình giúp gì được cho bạn?')).toBeInTheDocument();
    expect(screen.queryByText('Chào bạn.')).not.toBeInTheDocument();
  });

  it('gives the question back when no answer came', async () => {
    const failure = { type: 'error', error: 'No.', code: 'unavailable', reason: 'AGENT_UNAVAILABLE', retryable: true };
    const answers = [lines({ type: 'progress', step: 'thinking' }, failure), refusal(429, 'TOO_MANY_REQUESTS')];
    await open({ ...GUEST, [CHAT]: () => answers.shift() ?? lines() });
    ask('Xin chào');
    expect(await screen.findByRole('alert')).toHaveTextContent('Trợ lý hiện chưa kết nối.');
    expect(question()).toHaveValue('Xin chào');
    expect(screen.getAllByRole('article')).toHaveLength(1);

    press('Gửi tin nhắn');
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Bạn thao tác quá nhiều lần.');
    });
    // An answer that breaks off is no answer.
    press('Gửi tin nhắn');
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Trợ lý hiện chưa kết nối.');
    });
    expect(screen.getAllByRole('article')).toHaveLength(1);
  });

  it('leads to pages of the shop only, whatever the model writes', async () => {
    const answer = [
      '# Gợi ý',
      '- [Cửa hàng](/cua-hang?q=mg) và [trang khác](https://evil.example) hoặc [đây](//evil.example)',
      '<img src=x onerror=alert(1)>',
    ].join('\n');
    await open({ ...GUEST, [CHAT]: lines(replyOf({ answer })) });
    ask('Xin chào');
    expect(await screen.findByText('Gợi ý')).toBeInTheDocument();
    const message = screen.getAllByRole('article').at(-1);
    expect(within(message!).getAllByRole('link')).toHaveLength(1);
    expect(within(message!).getByRole('link', { name: 'Cửa hàng' })).toHaveAttribute('href', '/cua-hang?q=mg');
    expect(message).toHaveTextContent('trang khác hoặc đây');
    expect(message).toHaveTextContent('<img src=x onerror=alert(1)>');
  });
});

describe('what the assistant proposes', () => {
  it('goes into the bag only when the customer confirms it, and counts once', async () => {
    const { callsOf } = await openAction({ kind: 'cart_add', productId: 10, quantity: 2, product: RX_78 }, GUEST);
    expect(inBag()).toEqual([]);
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Số lượng' }), { target: { value: '3' } });
    press('Thêm vào giỏ');
    expect(await screen.findByText('Đã thêm 3 MG RX-78-2 vào giỏ.')).toBeInTheDocument();
    expect(inBag()).toEqual([{ productId: 10, quantity: 3 }]);
    expect(screen.getByText('✓ Thêm vào giỏ — đã thực hiện')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Thêm vào giỏ' })).not.toBeInTheDocument();

    ask('Rồi sao nữa?');
    await waitFor(() => {
      expect(callsOf(CHAT)).toHaveLength(2);
    });
    expect(callsOf(CHAT)[1]).toMatchObject({
      history: [{}, {}, { role: 'assistant', text: 'Đã thêm 3 MG RX-78-2 vào giỏ.' }],
    });
  });

  it('cannot be confirmed once the conversation went on', async () => {
    await openAction({ kind: 'cart_add', productId: 10, quantity: 1, product: RX_78 }, GUEST);
    ask('Thôi, mẫu khác đi');
    expect(await screen.findByText(/^Đề xuất trước đó/)).toBeInTheDocument();
  });

  it('asks a guest to sign in before anything of an account', async () => {
    await openAction({ kind: 'cancel_order', orderId: 5 }, GUEST);
    expect(screen.getByText('Đăng nhập để trợ lý hỗ trợ thao tác này.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hủy đơn hàng' })).not.toBeInTheDocument();
    const signIn = screen.getByRole('link', { name: 'Đăng nhập' });
    expect(signIn).toHaveAttribute('href', '/auth/signin?redirect=%2Fassistant');
  });

  it('checks a voucher and takes it to the bag', async () => {
    localStorage.setItem('cart', JSON.stringify([{ productId: 10, quantity: 1 }]));
    const option = {
      ...{ code: 'SALE10', title: 'Giảm 10%', benefitType: 'discount', discountVnd: 0 },
      ...{ expiresAt: '2027-01-01T00:00:00.000Z', refusal: 'VOUCHER_MIN_ORDER', missingVnd: 200_000 },
    };
    const options = [option, { ...option, refusal: null, missingVnd: 0, discountVnd: 100_000 }];
    const evaluate = 'POST /api/v1/vouchers/evaluate';
    const { callsOf } = await openAction(
      { kind: 'apply_coupon', code: 'sale10' },
      { ...MEMBER, [evaluate]: () => ({ body: { options: options.splice(0, 1) } }) },
    );
    press('Áp dụng mã giảm giá');
    expect(await screen.findByText(/200\.000/)).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
    press('Áp dụng mã giảm giá');
    expect(await screen.findByText('Đã áp dụng mã SALE10.')).toBeInTheDocument();
    expect(router.push).toHaveBeenCalledWith('/cart?coupon=SALE10');
    expect(callsOf(evaluate)[0]).toMatchObject({ codes: ['SALE10'], items: [{ productId: 10, quantity: 1 }] });
  });

  it('sends a message to the shop as the customer left it', async () => {
    const contact = 'POST /api/v1/contact';
    const { callsOf } = await openAction(
      { kind: 'contact', message: 'Shop ơi' },
      { ...MEMBER, [contact]: { status: 201, body: { id: 1 } } },
    );
    expect(screen.getByRole('textbox', { name: /Họ tên/ })).toHaveValue('Nguyễn An');
    expect(screen.getByRole('textbox', { name: /Nội dung gửi cửa hàng/ })).toHaveAttribute('minlength', '10');
    fireEvent.change(screen.getByRole('textbox', { name: /Nội dung gửi cửa hàng/ }), {
      target: { value: 'Shop ơi, còn MG Exia không?' },
    });
    press('Gửi liên hệ');
    expect(await screen.findByText('Đã gửi tin nhắn cho cửa hàng.')).toBeInTheDocument();
    expect(callsOf(contact)).toEqual([
      {
        ...{ name: 'Nguyễn An', email: ACCOUNT.email, phone: ACCOUNT.phone, company: '' },
        message: 'Shop ơi, còn MG Exia không?',
      },
    ]);
  });

  it.each([
    ['CANCELLED', 'Mình đặt nhầm mẫu', 'other', 'Đã hủy đơn #5.'],
    ['PENDING', '', 'changed_mind', 'Đã gửi yêu cầu huỷ. Cửa hàng sẽ xử lý và hoàn tiền nếu được chấp nhận.'],
  ])('cancels an order that is then %s', async (status, note, reason, words) => {
    const cancel = 'PUT /api/v1/orders/5/cancel';
    const { callsOf } = await openAction(
      { kind: 'cancel_order', orderId: 5, note, orderTotalVnd: 907_000 },
      { ...MEMBER, [cancel]: { body: { ...orderOf({ id: 5 }), status } } },
    );
    expect(screen.getByText(/Đơn hàng #5 · 907\.000/)).toBeInTheDocument();
    press('Hủy đơn hàng');
    expect(await screen.findByText(words)).toBeInTheDocument();
    expect(callsOf(cancel)).toEqual([{ reason, note }]);
  });

  it('posts a review in the words of the customer, who gives the stars', async () => {
    const review = 'POST /api/v1/reviews';
    const { callsOf } = await openAction(
      { kind: 'review', productId: 10, product: RX_78, title: 'Đẹp', content: 'Khớp chắc, màu đúng.' },
      { ...MEMBER, [review]: { status: 201, body: { points: 0, balance: 0 } } },
    );
    fireEvent.change(screen.getByRole('combobox', { name: 'Đánh giá của bạn' }), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('checkbox'));
    press('Đăng đánh giá');
    expect(await screen.findByText('Đã đăng đánh giá của bạn.')).toBeInTheDocument();
    expect(callsOf(review)).toEqual([{ productId: 10, rating: 4, title: 'Đẹp', content: 'Khớp chắc, màu đúng.' }]);
  });

  it('takes the contact to the page of the bag, where the order is placed', async () => {
    localStorage.setItem('cart', JSON.stringify([{ productId: 10, quantity: 1 }]));
    await openAction({ kind: 'checkout', shipping: { recipientName: 'Trần Bình', phone: '0911111111' } });
    press('Chuẩn bị thanh toán');
    await waitFor(() => {
      expect(router.push).toHaveBeenCalledWith('/cart#checkout');
    });
    const kept = sessionStorage.getItem(`checkout-address:${String(ACCOUNT.id)}`) ?? '{}';
    expect(JSON.parse(kept)).toMatchObject({ contact: { recipientName: 'Trần Bình', phone: '0911111111' } });
  });

  it('saves the changes of the account that the customer asked for', async () => {
    const save = 'PUT /api/v1/users/me';
    const { callsOf } = await openAction(
      { kind: 'update_profile', phone: '0911111111' },
      { ...MEMBER, [save]: { body: { user: { ...ACCOUNT, phone: '0911111111' } } } },
    );
    expect(screen.getByLabelText('Điện thoại')).toHaveValue('0911111111');
    press('Cập nhật tài khoản');
    expect(await screen.findByText('Đã cập nhật thông tin tài khoản.')).toBeInTheDocument();
    expect(callsOf(save)).toEqual([{ phone: '0911111111' }]);
  });

  it('ends the conversation when the customer signs out', async () => {
    const { callsOf } = await openAction(
      { kind: 'logout' },
      { ...MEMBER, 'POST /api/v1/auth/logout': { status: 204 } },
    );
    press('Đăng xuất');
    await waitFor(() => {
      expect(screen.queryByText('Chào bạn.')).not.toBeInTheDocument();
    });
    expect(callsOf('POST /api/v1/auth/logout')).toHaveLength(1);
    expect(router.push).toHaveBeenCalledWith('/');
  });
});

describe('the button of the assistant', () => {
  const button = (
    <>
      <AssistantLauncher label="Trợ lý Model Universe" />
      <AssistantWindow locale="vi" />
    </>
  );
  const openAssistant = (): void => {
    fireEvent.click(screen.getByRole('button', { name: /Trợ lý Model Universe/ }));
  };

  it('opens the conversation on any page, which goes on when it was closed', async () => {
    page.path = '/cua-hang';
    fakeVisitorApi({ ...GUEST, [CHAT]: lines(replyOf()) });
    renderPage(wrap(button));
    openAssistant();
    expect(await screen.findByRole('dialog', { name: 'Trợ lý Model Universe' })).toBeInTheDocument();
    ask('Xin chào');
    await screen.findByText('Chào bạn.');
    press('Thu gọn trợ lý');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    openAssistant();
    expect(await screen.findByText('Chào bạn.')).toBeInTheDocument();
  });

  it('opens with the question of a product page in its field', async () => {
    page.path = '/san-pham/mg-rx-78-2';
    fakeVisitorApi(GUEST);
    renderPage(
      wrap(
        <>
          <AskAbout label="Hỏi về mẫu này" question="Mẫu này thế nào?" />
          {button}
        </>,
      ),
    );
    press('Hỏi về mẫu này');
    expect(await screen.findByRole('textbox', { name: 'Tin nhắn cho trợ lý' })).toHaveValue('Mẫu này thế nào?');
  });

  it.each(['/auth/signin', '/assistant', '/cart'])('stays away from %s', (path) => {
    page.path = path;
    fakeVisitorApi(GUEST);
    renderPage(wrap(button));
    expect(screen.queryByRole('button', { name: /Trợ lý Model Universe/ })).not.toBeInTheDocument();
  });

  it('gives way to the footer, and comes back above it', () => {
    page.path = '/cua-hang';
    let report: IntersectionObserverCallback | undefined;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
        constructor(callback: IntersectionObserverCallback) {
          report = callback;
        }
      },
    );
    fakeVisitorApi(GUEST);
    const { container } = renderPage(
      wrap(
        <>
          <footer className="mu-footer" />
          {button}
        </>,
      ),
    );
    const reach = (isIntersecting: boolean): void => {
      act(() => report?.([{ isIntersecting } as IntersectionObserverEntry], {} as IntersectionObserver));
    };
    reach(true);
    expect(container.querySelector('.agent-launcher')).toHaveAttribute('data-away', 'true');
    reach(false);
    expect(container.querySelector('.agent-launcher')).toHaveAttribute('data-away', 'false');
  });
});
