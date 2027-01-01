import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServicesPage } from '@/features/services/pages/services-page';
import { MediaGallery } from '@/features/services/components/media-gallery';
import { SessionProvider } from '@/features/session/components/session-provider';
import { PageTexts } from '@/i18n/page-texts';
import { renderPage } from './render-page';
import { buybackOf, DECIDED_TRADE, pawnOf } from './trade-in-fixtures';
import { ACCOUNT, fakeVisitorApi, refusal } from './visitor-api';

vi.mock('@/i18n/navigation', () => ({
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

const open = (answers: Parameters<typeof fakeVisitorApi>[0], initialTab?: string) => {
  const api = fakeVisitorApi(answers);
  renderPage(
    <SessionProvider>
      <ServicesPage locale="vi" photos={[]} initialTab={initialTab} />
    </SessionProvider>,
  );
  return api;
};
const GUEST = { 'GET /api/v1/auth/me': { body: { user: null } } };
const MEMBER = { 'GET /api/v1/auth/me': { body: { user: ACCOUNT } } };

afterEach(() => {
  vi.unstubAllGlobals();
  globalThis.history.replaceState(null, '', '/');
});

describe('the services of the shop', () => {
  it('shows one service at a time, chosen by a tile, the arrow keys or the address', () => {
    globalThis.history.replaceState(null, '', '#pawn');
    open(GUEST);
    const pawn = screen.getByRole('tab', { name: /Cầm cố/ });
    expect(pawn).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(pawn, { key: 'ArrowLeft' });
    expect(screen.getByRole('tab', { name: /Trade/ })).toHaveFocus();
    expect(globalThis.location.hash).toBe('#trade');
    fireEvent.click(screen.getByRole('tab', { name: /Thu mua/ }));
    expect(screen.getByRole('tabpanel', { name: /Thu mua/ })).toHaveAttribute('data-active', 'true');
  });

  it('finds a question without its marks, and says when there is none', () => {
    open(GUEST, 'faq');
    const search = screen.getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'giu hang' } });
    expect(screen.getByRole('button', { name: /Dịch vụ Giữ mô hình/ })).toBeInTheDocument();
    fireEvent.change(search, { target: { value: 'zzz' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xem tất cả câu hỏi' }));
    expect(screen.getAllByRole('article')).toHaveLength(8);
  });
  it('keeps the chosen tab in the address', () => {
    open(GUEST);
    fireEvent.click(screen.getByRole('button', { name: 'Hỏi đáp' }));
    expect(globalThis.location.search).toBe('?tab=faq');
    fireEvent.click(screen.getByRole('button', { name: 'Dịch vụ' }));
    expect(globalThis.location.search).toBe('');
  });

  it('moves focus into the media lightbox and returns it when closed', async () => {
    renderPage(
      <PageTexts locale="vi" namespaces={['mediaGallery']}>
        <MediaGallery title="Ảnh mẫu" files={[{ id: 1, originalName: 'front.jpg', mimeType: 'image/jpeg' }]} />
      </PageTexts>,
    );
    const trigger = screen.getByRole('button', { name: /front\.jpg/ });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: 'Enter' });
    const dialog = await screen.findByRole('dialog', { name: 'front.jpg' });
    expect(within(dialog).getByRole('button', { name: /Đóng/ })).toHaveFocus();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(trigger).toHaveFocus();
  });
});

describe('what a customer offered to the shop', () => {
  const REQUESTS = {
    ...MEMBER,
    'GET /api/v1/buyback': {
      body: [
        buybackOf(),
        buybackOf({ ...DECIDED_TRADE, id: 6, asset: { ...buybackOf().asset, name: 'MG Sazabi' } }),
        buybackOf({ id: 7, status: 'completed', asset: { ...buybackOf().asset, name: 'RG Hi-Nu' } }),
      ],
    },
    'GET /api/v1/pawn': { body: [pawnOf()] },
    'GET /api/v1/buyback/5': { body: buybackOf() },
  };

  it('asks a guest to sign in', () => {
    open(GUEST, 'history');
    expect(screen.getByRole('link', { name: /Đăng nhập/ })).toHaveAttribute('href', '/auth/signin?redirect=/services');
  });

  it('counts whom each request waits for, and filters by it and by words', async () => {
    open(REQUESTS, 'history');
    expect(await screen.findByRole('heading', { name: 'MG Sazabi' })).toBeInTheDocument();
    expect(screen.getByText('610.000 ₫')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cần bạn xử lý' }));
    expect(screen.queryByRole('heading', { name: 'RG Hi-Nu' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tất cả trạng thái' }));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'tm7' } });
    expect(screen.getByRole('heading', { name: 'RG Hi-Nu' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'MG Sazabi' })).toBeNull();
  });

  it('shows the steps of a request without leaving the page', async () => {
    const api = open(REQUESTS, 'history');
    const card = (await screen.findAllByRole('heading', { name: 'HG Aerial' }))[0]?.closest('.group');
    if (!(card instanceof HTMLElement)) throw new Error('No request.');
    fireEvent.click(within(card).getByRole('button', { name: 'Xem nhanh' }));
    const dialog = await screen.findByRole('dialog');
    expect(api.callsOf('GET /api/v1/buyback/5')).toHaveLength(1);
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => {
      expect(dialog).not.toBeInTheDocument();
    });
  });

  it('shows an error with retry instead of an empty list when requests fail to load', async () => {
    let shouldFail = true;
    open(
      {
        ...MEMBER,
        'GET /api/v1/buyback': () => (shouldFail ? refusal(503, 'UNAVAILABLE') : { body: [buybackOf()] }),
        'GET /api/v1/pawn': () => (shouldFail ? refusal(503, 'UNAVAILABLE') : { body: [] }),
        'GET /api/v1/buyback/5': refusal(503, 'UNAVAILABLE'),
      },
      'history',
    );
    const alert = await screen.findByRole('alert');
    expect(alert).toBeInTheDocument();
    expect(screen.queryByText('Bạn chưa có yêu cầu dịch vụ nào')).toBeNull();

    shouldFail = false;
    fireEvent.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('heading', { name: 'HG Aerial' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Xem nhanh' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('clears loaded requests and an open preview modal when another account signs in', async () => {
    let currentUser = ACCOUNT;
    open(
      {
        'GET /api/v1/auth/me': () => ({ body: { user: currentUser } }),
        'GET /api/v1/buyback': () =>
          currentUser.id === ACCOUNT.id ? { body: [buybackOf()] } : { status: 500, body: { error: 'fail' } },
        'GET /api/v1/pawn': () =>
          currentUser.id === ACCOUNT.id ? { body: [pawnOf()] } : { status: 500, body: { error: 'fail' } },
        'GET /api/v1/buyback/5': { body: buybackOf() },
      },
      'history',
    );
    const card = (await screen.findAllByRole('heading', { name: 'HG Aerial' }))[0]?.closest('.group');
    if (!(card instanceof HTMLElement)) throw new Error('No request.');
    fireEvent.click(within(card).getByRole('button', { name: 'Xem nhanh' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    currentUser = { ...ACCOUNT, id: 99, firstName: 'Bình', email: 'b@shop.example' };
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'HG Aerial' })).toBeNull();
  });
});
