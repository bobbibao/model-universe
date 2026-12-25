import { Image } from '@mu/ui';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ResizedImages } from '@/features/shell/islands/resized-images.island';
import { serviceQuestions } from '@/features/services/data';
import { ServiceFaqIsland } from '@/features/services/islands/service-faq.island';
import { ServicesTabsIsland } from '@/features/services/islands/services-tabs.island';
import { StoreHeaderIsland } from '@/features/shell/islands/store-header.island';
import { PageTexts } from '@/i18n/page-texts';
import { renderPage } from './render-page';
import { fakeVisitorApi, refusal } from './visitor-api';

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

describe('storefront interactive islands', () => {
  it('asks for a picture in the width of its place, but not for one that is only on this device', () => {
    render(
      <ResizedImages>
        <Image src="https://cdn.example.com/sazabi.jpg" alt="Sazabi" sizes="50vw" isPriority />
        <Image src="blob:http://localhost/1" alt="Preview" />
      </ResizedImages>,
    );
    const photo = screen.getByRole('img', { name: 'Sazabi' });
    expect(photo.getAttribute('srcset')).toMatch(/url=https%3A%2F%2Fcdn\.example\.com%2Fsazabi\.jpg&w=640&q=75 640w/);
    expect(photo).toHaveAttribute('fetchpriority', 'high');
    expect(screen.getByRole('img', { name: 'Preview' })).toHaveAttribute('src', 'blob:http://localhost/1');
  });

  const renderHeader = (hasAssistant = false) =>
    renderPage(
      <PageTexts locale="vi" namespaces={['nav']}>
        <StoreHeaderIsland locale="vi" hasAssistant={hasAssistant} />
      </PageTexts>,
    );

  it('marks the page in the header and switches the language on the same page', () => {
    renderHeader();
    const nav = within(screen.getByRole('navigation', { name: 'Điều hướng chính' }));
    expect(nav.getAllByRole('link').map((link) => link.textContent)).toEqual(['Mô hình', 'Ưu đãi', 'Dịch vụ']);
    expect(nav.getByRole('link', { name: 'Mô hình' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Switch to English' })).toHaveAttribute(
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
          <ServicesTabsIsland
            services={<p>Thu mua</p>}
            history={<p>Lịch sử</p>}
            faq={<ServiceFaqIsland items={serviceQuestions('vi')} />}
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
});
