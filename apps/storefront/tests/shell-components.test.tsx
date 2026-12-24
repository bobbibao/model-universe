import { fireEvent, render, screen } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ContactFormIsland, type IContactFormLabels } from '@/features/contact/islands/contact-form.island';
import { FaqAccordionIsland } from '@/features/guides/islands/faq-accordion.island';
import { ServicesTabsIsland } from '@/features/services/islands/services-tabs.island';
import { StorefrontHeaderIsland } from '@/features/shell/islands/storefront-header.island';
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

const contactLabels: IContactFormLabels = {
  openNow: 'Open now',
  closedNow: 'Closed',
  openHours: '08:00 – 22:00',
  formTitle: 'Send a message',
  formIntro: 'We reply quickly.',
  formTopic: 'Topic',
  topicLabels: {
    topicAdviceTitle: 'Kit advice',
    topicOrderTitle: 'Order',
    topicServiceTitle: 'Services',
    topicPartnerTitle: 'Partner',
    topicOther: 'Other',
  },
  name: 'Your name',
  email: 'Email',
  phone: 'Phone',
  company: 'Company',
  optional: 'optional',
  message: 'Message',
  messagePlaceholder: 'Write your message',
  send: 'Send inquiry',
  privacy: 'Used only to reply.',
  thanks: 'We have it',
  reply: 'We answer by email.',
  viaMessenger: 'Send with Messenger',
  sendAnother: 'Send another',
  nameError: 'Enter your name',
  emailError: 'Enter a valid email',
  messageError: 'Message is too short',
};

describe('storefront interactive islands', () => {
  it('renders the header navigation and locale switch link preserving path and query', () => {
    render(
      <StorefrontHeaderIsland
        locale="vi"
        labels={{
          navCatalog: 'Cửa hàng',
          navOffers: 'Ưu đãi',
          navServices: 'Dịch vụ',
          navGuides: 'Hướng dẫn',
          navSearch: 'Tìm kiếm',
          navSaved: 'Yêu thích',
          navContact: 'Liên hệ',
          navSignIn: 'Đăng nhập',
          navAccount: 'Tài khoản',
          navCart: 'Giỏ hàng',
          mainNav: 'Điều hướng chính',
          menuNav: 'Menu',
          menu: 'Mở menu',
          closeMenu: 'Đóng menu',
          languageSwitch: 'Switch to English',
        }}
      />,
    );

    expect(screen.getByRole('link', { name: 'Cửa hàng' })).toHaveAttribute('aria-current', 'page');
    const langLink = screen.getByRole('link', { name: 'Switch to English' });
    expect(langLink).toHaveAttribute('href', '/en/cua-hang?sort=popular');
  });

  it('toggles FAQ accordion items accessibly', () => {
    render(
      <FaqAccordionIsland
        items={[
          { id: 'q1', question: 'Shop có ship COD không?', answer: 'Có giao COD toàn quốc.' },
          { id: 'q2', question: 'Có thu mua kit đã ráp không?', answer: 'Có thu mua cả kit đã ráp.' },
        ]}
      />,
    );

    const firstButton = screen.getByRole('button', { name: 'Shop có ship COD không?' });
    expect(firstButton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Có giao COD toàn quốc.')).toBeInTheDocument();

    const secondButton = screen.getByRole('button', { name: 'Có thu mua kit đã ráp không?' });
    expect(secondButton).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(secondButton);
    expect(secondButton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Có thu mua cả kit đã ráp.')).toBeInTheDocument();
  });

  it('switches between services overview and FAQ tabs', () => {
    render(
      <ServicesTabsIsland
        servicesTabLabel="Services"
        faqTabLabel="Questions"
        services={[
          {
            key: 'sell',
            number: '01',
            iconName: 'box',
            name: 'Buyback',
            summary: 'Sell your kits quickly.',
            fact: 'Up to 83%',
            route: '/services/sell',
            actionLabel: 'Details',
          },
        ]}
        faqItems={[{ id: 'faq-1', question: 'How fast is buyback?', answer: 'Same day.' }]}
      />,
    );

    expect(screen.getByText('Buyback')).toBeInTheDocument();
    const faqTab = screen.getByRole('tab', { name: 'Questions' });
    fireEvent.mouseDown(faqTab);
    fireEvent.click(faqTab);
    expect(screen.getByText('How fast is buyback?')).toBeInTheDocument();
  });

  it('sends the message to the shop, and keeps it when the shop cannot take it now', async () => {
    let isBusy = true;
    const api = fakeVisitorApi({
      'POST /api/v1/contact': () => (isBusy ? refusal(429, 'TOO_MANY_REQUESTS', { 'Retry-After': '120' }) : {}),
    });
    renderPage(
      <PageTexts locale="vi" namespaces={['refusals']}>
        <ContactFormIsland labels={contactLabels} />
      </PageTexts>,
    );
    const send = () => fireEvent.click(screen.getByRole('button', { name: 'Send inquiry' }));

    send();
    expect(await screen.findByText('Enter your name')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Your name/i), { target: { value: 'Bao Le' } });
    fireEvent.change(screen.getByLabelText(/Email/i), { target: { value: 'bao@example.com' } });
    fireEvent.change(screen.getByRole('textbox', { name: /Message/i }), {
      target: { value: 'Looking for MG Sazabi Ver.Ka in stock.' },
    });
    send();
    expect(await screen.findByText('Có quá nhiều yêu cầu cùng lúc. Hãy thử lại sau 2 phút.')).toBeInTheDocument();
    const message = '[Kit advice] Looking for MG Sazabi Ver.Ka in stock.';
    expect(screen.getByRole('link', { name: 'Send with Messenger' })).toHaveAttribute(
      'href',
      `https://m.me/modeluniverse.vn?text=${encodeURIComponent(message)}`,
    );

    isBusy = false;
    send();
    expect(await screen.findByRole('heading', { name: 'We have it' })).toBeInTheDocument();
    expect(api.callsOf('POST /api/v1/contact').at(-1)).toEqual({
      ...{ name: 'Bao Le', email: 'bao@example.com', phone: '', company: '', message },
    });
    vi.unstubAllGlobals();
  });
});
