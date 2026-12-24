import { screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import ErrorPage from '@/app/[locale]/error';
import { renderPage } from './render-page';

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { readonly href: string; readonly children: ReactNode }) => <a href={href}>{children}</a>,
}));

it('shows the code the shop was told, without what went wrong inside', async () => {
  const fetched = vi.fn<(url: string, init: { readonly body: string }) => Promise<void>>().mockResolvedValue();
  vi.stubGlobal('fetch', fetched);
  renderPage(<ErrorPage error={Object.assign(new Error('x is undefined'), { digest: '42' })} reset={vi.fn()} />);

  const shown = await screen.findByText(/^Mã lỗi: /);
  const report = JSON.parse(fetched.mock.calls[0]?.[1].body ?? '') as Record<string, string>;
  expect(report).toMatchObject({ message: 'x is undefined', code: 'PAGE_CRASH' });
  expect(report.detail).toMatch(/^42\n/);
  expect(shown).toHaveTextContent(`Mã lỗi: ${report.ref}`);
  expect(document.body).not.toHaveTextContent('undefined');
});
