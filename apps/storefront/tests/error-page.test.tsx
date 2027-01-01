import { screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import ErrorPage from '@/app/[locale]/error';
import { getMessagesForLocale } from '@/i18n/messages';
import { renderPage } from './render-page';

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { readonly href: string; readonly children: ReactNode }) => <a href={href}>{children}</a>,
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

it('tells the shop what went wrong inside, and the visitor only that something did', () => {
  const fetched = vi.fn<(url: string, init: { readonly body: string }) => Promise<void>>().mockResolvedValue();
  vi.stubGlobal('fetch', fetched);
  renderPage(<ErrorPage error={Object.assign(new Error('x is undefined'), { digest: '42' })} reset={vi.fn()} />);

  const report = JSON.parse(fetched.mock.calls[0]?.[1].body ?? '') as Record<string, string>;
  expect(report).toMatchObject({ message: 'x is undefined', code: 'PAGE_CRASH' });
  expect(report.detail).toMatch(/^42\n/);
  expect(report.ref).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Đã có lỗi xảy ra' })).toBeInTheDocument();
  expect(document.body).not.toHaveTextContent('undefined');
});

it('renders the error boundary on the server without calling createPortal', () => {
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="vi" messages={getMessagesForLocale('vi')}>
      <ErrorPage error={new Error('boom')} reset={vi.fn()} />
    </NextIntlClientProvider>,
  );

  expect(html).toContain('Đã có lỗi xảy ra');
  expect(html).toContain('Thử lại');
  expect(html).not.toContain('boom');
});
