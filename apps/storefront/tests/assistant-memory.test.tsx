import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AssistantMemoryPage from '@/app/[locale]/account/assistant/page';
import NoticesPage from '@/app/[locale]/account/notifications/page';
import { SessionProvider } from '@/features/session/components/session-provider';
import { renderPage } from './render-page';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/account/assistant',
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

const MEMORY = 'GET /api/v1/assistant/memory';
const SIGNED_IN = {
  'GET /api/v1/auth/me': { body: { user: ACCOUNT } },
  'GET /api/v1/wishlist': { body: [] },
  'GET /api/v1/restocks': { body: [] },
  'GET /api/v1/notifications': { body: { items: [], page: 1, perPage: 1, total: 0, unread: 0 } },
};
const LEARNED_AT = '2026-12-24T03:00:00.000Z';
const RG = { id: 1, kind: 'interest', text: 'Thích dòng RG', quote: 'mình thích RG', learnedAt: LEARNED_AT };
const BUDGET = { id: 2, kind: 'budget', text: 'Khoảng 1.500.000đ', quote: 'tầm 1 triệu rưỡi', learnedAt: LEARNED_AT };
const params = { params: Promise.resolve({ locale: 'vi' }) };

const open = async (answers: Parameters<typeof fakeVisitorApi>[0]) => {
  const api = fakeVisitorApi({ ...SIGNED_IN, ...answers });
  renderPage(<SessionProvider>{await AssistantMemoryPage(params)}</SessionProvider>);
  await screen.findByRole('heading', { name: 'Trợ lý nhớ gì về bạn' });
  return api;
};
const press = (name: string): void => {
  fireEvent.click(screen.getByRole('button', { name }));
};
const confirm = async (): Promise<void> => {
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xóa' }));
};

beforeEach(() => {
  vi.stubEnv('SHOP_HAS_ASSISTANT', 'true');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('what the assistant remembers', () => {
  it('is shown with the words of the customer, who deletes one thing or everything', async () => {
    let facts = [RG, BUDGET];
    const { callsOf } = await open({
      [MEMORY]: () => ({ body: { used: ['orders', 'preferences'], facts } }),
      'DELETE /api/v1/assistant/memory/1': () => {
        facts = [BUDGET];
        return {};
      },
      'DELETE /api/v1/assistant/memory': () => {
        facts = [];
        return {};
      },
    });
    expect(await screen.findByText('Bạn nói: “mình thích RG”')).toBeInTheDocument();
    expect(screen.getByText('Đơn hàng', { selector: 'li' })).toBeInTheDocument();
    expect(screen.queryByText('Yêu cầu đổi trả')).not.toBeInTheDocument();

    press('Xóa: Thích dòng RG');
    expect(callsOf('DELETE /api/v1/assistant/memory/1')).toHaveLength(0);
    await confirm();
    await waitFor(() => {
      expect(screen.queryByText('Thích dòng RG')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Khoảng 1.500.000đ')).toBeInTheDocument();

    press('Xóa tất cả');
    await confirm();
    expect(await screen.findByText('Trợ lý chưa ghi lại điều gì')).toBeInTheDocument();
    expect(callsOf('DELETE /api/v1/assistant/memory')).toHaveLength(1);
  });

  it('stays on the page when the shop could not delete it', async () => {
    await open({
      [MEMORY]: { body: { used: [], facts: [RG] } },
      'DELETE /api/v1/assistant/memory/1': refusal(503, 'UNAVAILABLE'),
    });
    expect(await screen.findByText(/Shop đang tắt phần này/)).toBeInTheDocument();
    press('Xóa: Thích dòng RG');
    await confirm();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.queryByText('Đã xóa.')).not.toBeInTheDocument();
    expect(screen.getByText('Thích dòng RG')).toBeInTheDocument();
  });

  it('can be read again after a failure', async () => {
    let isDown = true;
    await open({
      [MEMORY]: () => (isDown ? refusal(503, 'UNAVAILABLE') : { body: { used: [], facts: [RG] } }),
    });
    await screen.findByRole('button', { name: 'Thử lại' });
    isDown = false;
    press('Thử lại');
    expect(await screen.findByText('Thích dòng RG')).toBeInTheDocument();
  });

  it('has no page and no link in a shop without the assistant', async () => {
    vi.stubEnv('SHOP_HAS_ASSISTANT', 'false');
    await expect(AssistantMemoryPage(params)).rejects.toMatchObject({
      digest: expect.stringContaining('/vi/user-profile') as unknown,
    });
    fakeVisitorApi({
      ...SIGNED_IN,
      'GET /api/v1/notifications/preferences': {
        body: {
          topics: [{ topic: 'voucher', isRequired: false, hasEmail: true, hasInbox: true, hasPush: true }],
          pushKey: null,
        },
      },
    });
    renderPage(<SessionProvider>{await NoticesPage(params)}</SessionProvider>);
    expect(await screen.findByRole('heading', { name: 'Thông báo của bạn' })).toBeInTheDocument();
    // The links are looked for once everything is there.
    expect(await screen.findByText('Chưa có thông báo.')).toBeInTheDocument();
    expect((await screen.findAllByRole('checkbox')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: 'Trợ lý' })).not.toBeInTheDocument();
  });
});
