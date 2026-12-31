import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DateTimeInput } from '@/components/forms/date-time-input/date-time-input';
import { Carousel } from '@/components/layout/carousel';
import { ConsentBanner } from '@/features/consent/components/consent-banner';
import { saveConsent } from '@/features/consent/utils/consent';
import { GuideDetailPage } from '@/features/guides/pages/guide-detail-page';
import { GuideListPage } from '@/features/guides/pages/guide-list-page';
import { findGuide, guidesFor } from '@/features/guides/utils/data';
import { serviceQuestions } from '@/features/services/utils/data';
import { ServiceFaq } from '@/features/services/components/service-faq';
import { ServicesTabs } from '@/features/services/components/services-tabs';
import { SessionProvider } from '@/features/session/components/session-provider';
import { ConsentSettings } from '@/features/shell/components/footer-buttons';
import { StoreHeader } from '@/features/shell/components/store-header';
import { StorefrontShell } from '@/features/shell/components/storefront-shell';
import { PageTexts } from '@/i18n/page-texts';
import { renderPage } from './render-page';
import { fakeVisitorApi } from './visitor-api';

vi.mock('embla-carousel-react', () => ({
  default: () => [
    vi.fn(),
    {
      selectedScrollSnap: () => 0,
      scrollSnapList: () => [0, 1],
      canScrollPrev: () => true,
      canScrollNext: () => true,
      on() {
        return this;
      },
      off() {
        return this;
      },
      scrollPrev: vi.fn(),
      scrollNext: vi.fn(),
      scrollTo: vi.fn(),
    },
  ],
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('sort=popular'),
}));

vi.mock('@/i18n/navigation', () => ({
  usePathname: () => '/cua-hang',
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

describe('interactive parts of the frame', () => {
  const renderHeader = (hasAssistant = false) =>
    renderPage(
      <PageTexts locale="vi" namespaces={['nav']}>
        <StoreHeader locale="vi" hasAssistant={hasAssistant} />
      </PageTexts>,
    );

  it('marks the page in the header and switches the language on the same page', () => {
    renderHeader();
    const nav = within(screen.getByRole('navigation', { name: 'Điều hướng chính' }));
    expect(nav.getAllByRole('link').map((link) => link.textContent)).toEqual(['Mô hình', 'Đồ lẻ', 'Ưu đãi', 'Dịch vụ']);
    expect(nav.getByRole('link', { name: 'Mô hình' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'EN, Switch to English' })).toHaveAttribute(
      'href',
      '/en/cua-hang?sort=popular',
    );
    expect(screen.getByRole('link', { name: 'Tìm mô hình' })).toHaveAttribute('href', '/cua-hang#filter-q');
  });

  it('opens the menu of a phone, and Escape gives the focus back to its button', () => {
    renderHeader(true);
    const button = screen.getByRole('button', { name: 'Mở điều hướng' });
    fireEvent.click(button);
    const menu = within(document.querySelector<HTMLElement>('#store-mobile-menu')!);
    expect(menu.getByRole('link', { name: 'Trợ lý' })).toHaveAttribute('href', '/assistant');
    expect(menu.getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute('href', '/auth/signin');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.querySelector('#store-mobile-menu')).toBeNull();
    expect(button).toHaveFocus();
  });

  it('switches between the services, the requests of the customer and the questions', () => {
    const renderTabs = (initialTab?: string) =>
      renderPage(
        <PageTexts locale="vi" namespaces={['serviceGuide', 'services', 'contactHub']}>
          <ServicesTabs
            services={<p>Thu mua</p>}
            history={<p>Lịch sử</p>}
            faq={<ServiceFaq items={serviceQuestions('vi')} />}
            initialTab={initialTab}
          />
        </PageTexts>,
      );
    const { unmount } = renderTabs();
    const press = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }));
    expect(screen.getByText('Thu mua')).toBeInTheDocument();
    press('Yêu cầu của tôi');
    expect(screen.getByText('Lịch sử')).toBeInTheDocument();

    press('Hỏi đáp');
    const questions = (): number => screen.queryAllByRole('article').length;
    const all = questions();
    expect(all).toBeGreaterThan(5);
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Chủ đề câu hỏi' })).getByRole('button', { name: /^Cầm cố/ }),
    );
    expect(questions()).toBeLessThan(all);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'không có câu này' } });
    expect(questions()).toBe(0);
    press('Xem tất cả câu hỏi');
    expect(questions()).toBe(all);

    unmount();
    renderTabs('history');
    expect(screen.getByText('Lịch sử')).toBeInTheDocument();
  });

  it('reserves Carousel slide dots on initial render before Embla initializes', () => {
    renderPage(
      <Carousel label="Nổi bật">
        <div>Một</div>
        <div>Hai</div>
        <div>Ba</div>
      </Carousel>,
      'vi',
    );
    expect(screen.getByRole('button', { name: 'Trang 1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trang 2' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trang 3' })).toBeInTheDocument();
  });

  it('localizes Carousel arrows and slide dots in both Vietnamese and English', async () => {
    const { unmount } = renderPage(
      <Carousel label="Nổi bật">
        <div>Một</div>
        <div>Hai</div>
      </Carousel>,
      'vi',
    );
    expect(await screen.findByRole('button', { name: 'Trước' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tiếp' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trang 1' })).toBeInTheDocument();
    unmount();

    renderPage(
      <Carousel label="Featured">
        <div>One</div>
        <div>Two</div>
      </Carousel>,
      'en',
    );
    expect(await screen.findByRole('button', { name: 'Previous' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Slide 1' })).toBeInTheDocument();
  });

  it('returns focus to the cookie preferences button on Escape and save', () => {
    saveConsent({ analytics: false, marketing: false });
    renderPage(
      <>
        <ConsentSettings label="Cookie preferences" />
        <ConsentBanner />
      </>,
      'en',
    );
    const trigger = screen.getByRole('button', { name: 'Cookie preferences' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Cookie settings' });
    expect(dialog).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger).toHaveFocus();

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('button', { name: 'Save choices' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it('renders guide list and detail pages in English on /en and localizes breadcrumb label on /vi', async () => {
    const enGuides = guidesFor('en');
    const { unmount } = renderPage(<GuideListPage guides={enGuides} locale="en" />, 'en');
    expect(screen.getByRole('heading', { level: 1, name: 'Model kit guides' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Read guide/ })).toHaveLength(enGuides.length);
    unmount();

    const enGuide = findGuide('gunpla-la-gi-phan-biet-hg-rg-mg-pg', 'en')!;
    const { unmount: unmountDetail } = renderPage(<GuideDetailPage guide={enGuide} locale="en" />, 'en');
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: enGuide.title })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Frequently asked questions' })).toBeInTheDocument();
    unmountDetail();

    const viGuide = findGuide('gunpla-la-gi-phan-biet-hg-rg-mg-pg', 'vi')!;
    renderPage(<GuideDetailPage guide={viGuide} locale="vi" />, 'vi');
    await waitFor(() => {
      expect(screen.getByRole('navigation', { name: 'Đường dẫn trang' })).toBeInTheDocument();
    });
  });

  it('moves focus into the DateTimeInput calendar when opened and returns it when closed', () => {
    const onValue = vi.fn();
    renderPage(
      <PageTexts locale="en" namespaces={['calendar']}>
        <DateTimeInput value="2026-12-24" onValue={onValue} />
      </PageTexts>,
      'en',
    );
    const trigger = screen.getByRole('button', { name: 'Open calendar' });
    trigger.focus();
    fireEvent.click(trigger);

    const calendar = screen.getByRole('region', { name: 'Schedule' });
    expect(calendar.contains(document.activeElement)).toBe(true);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: 'Schedule' })).toBeNull();
    expect(trigger).toHaveFocus();

    fireEvent.click(trigger);
    const reopened = screen.getByRole('region', { name: 'Schedule' });
    expect(reopened.contains(document.activeElement)).toBe(true);
    fireEvent.click(within(reopened).getByRole('button', { name: 'Cancel' }));
    expect(trigger).toHaveFocus();

    fireEvent.click(trigger);
    const confirmed = screen.getByRole('region', { name: 'Schedule' });
    expect(confirmed.contains(document.activeElement)).toBe(true);
    fireEvent.click(within(confirmed).getByRole('button', { name: 'Use this time' }));
    expect(onValue).toHaveBeenCalledWith('2026-12-24');
    expect(trigger).toHaveFocus();

    fireEvent.click(trigger);
    const popover = document.querySelector<HTMLElement>('.dt-popover')!;
    expect(popover.contains(document.activeElement)).toBe(true);
    const toggle = new Event('toggle');
    Object.defineProperty(toggle, 'newState', { value: 'closed' });
    fireEvent(popover, toggle);
    expect(trigger).toHaveFocus();
  });

  it('places a visually hidden skip-to-content link as the first keyboard stop in StorefrontShell', () => {
    fakeVisitorApi({ 'GET /api/v1/auth/me': { body: { user: null } } });
    const { container, unmount } = renderPage(
      <SessionProvider>
        <StorefrontShell locale="vi">
          <p>Nội dung</p>
        </StorefrontShell>
      </SessionProvider>,
      'vi',
    );
    const firstLink = container.querySelector('.mu-shell a[href]');
    expect(firstLink).toHaveAttribute('href', '#main');
    expect(firstLink).toHaveTextContent('Chuyển đến nội dung chính');
    expect(firstLink?.className).toContain('sr-only');
    expect(firstLink?.className).toContain('focus:not-sr-only');
    expect(container.querySelector('main#main')).toBeInTheDocument();
    unmount();

    const enView = renderPage(
      <SessionProvider>
        <StorefrontShell locale="en">
          <p>Content</p>
        </StorefrontShell>
      </SessionProvider>,
      'en',
    );
    const enSkip = enView.container.querySelector('.mu-shell a[href]');
    expect(enSkip).toHaveAttribute('href', '#main');
    expect(enSkip).toHaveTextContent('Skip to content');
    vi.unstubAllGlobals();
  });
});
