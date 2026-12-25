import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FaqList } from '@/components/faq-list';
import { ToastHost } from '@/components/toast';
import { ContactFormIsland } from '@/features/contact/islands/contact-form.island';
import { PageTexts } from '@/i18n/page-texts';
import { renderPage } from './render-page';
import { fakeVisitorApi, refusal } from './visitor-api';

vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => '/contact' }));

describe('pages of the shop about itself', () => {
  it('shows every question, with the first answer open', () => {
    render(
      <FaqList
        items={[
          { id: 'q1', question: 'Shop có ship COD không?', answer: 'Có giao COD toàn quốc.' },
          { id: 'q2', question: 'Có thu mua kit đã ráp không?', answer: 'Có thu mua cả kit đã ráp.' },
        ]}
      />,
    );
    expect(screen.getAllByRole('group').map((entry) => entry.hasAttribute('open'))).toEqual([true, false]);
    expect(screen.getByText('Có thu mua cả kit đã ráp.')).toBeInTheDocument();
  });

  it('sends the message to the shop, and keeps it when the shop cannot take it now', async () => {
    let isBusy = true;
    const api = fakeVisitorApi({
      'POST /api/v1/contact': () => (isBusy ? refusal(429, 'TOO_MANY_REQUESTS', { 'Retry-After': '120' }) : {}),
    });
    renderPage(
      <PageTexts locale="vi" namespaces={['contactHub', 'refusals', 'studioContent']}>
        <ContactFormIsland />
        <ToastHost closeLabel="Đóng" />
      </PageTexts>,
    );
    const send = () => fireEvent.click(screen.getByRole('button', { name: 'Gửi tin nhắn' }));

    send();
    expect(await screen.findByText('Vui lòng nhập họ tên.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Họ tên'), { target: { value: 'Bao Le' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'bao@example.com' } });
    fireEvent.change(screen.getByLabelText('Nội dung'), { target: { value: 'Shop còn MG Sazabi Ver.Ka không?' } });
    send();
    expect(await screen.findByText('Bạn thao tác quá nhiều lần. Vui lòng thử lại sau 2 phút.')).toBeInTheDocument();
    expect(screen.getByLabelText('Nội dung')).toHaveValue('Shop còn MG Sazabi Ver.Ka không?');

    isBusy = false;
    send();
    expect(await screen.findByRole('status')).toHaveTextContent('Đã nhận lời nhắn. Cảm ơn bạn!');
    expect(api.callsOf('POST /api/v1/contact').at(-1)).toEqual({
      ...{ name: 'Bao Le', email: 'bao@example.com', phone: '', company: '' },
      message: '[Tư vấn chọn mô hình] Shop còn MG Sazabi Ver.Ka không?',
    });
    vi.unstubAllGlobals();
  });
});
