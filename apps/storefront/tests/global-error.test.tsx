import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import GlobalError from '@/app/global-error';

afterEach(() => {
  vi.unstubAllGlobals();
  globalThis.history.replaceState(null, '', '/');
});

// In a file of its own: it renders <html> and <body>, which React takes over for the rest of the file.
it('renders a standalone global error boundary in the visitor language with retry and home links', () => {
  const fetched = vi.fn<(url: string, init: { readonly body: string }) => Promise<void>>().mockResolvedValue();
  const reset = vi.fn();
  vi.stubGlobal('fetch', fetched);
  globalThis.history.replaceState(null, '', '/en/cua-hang');

  render(<GlobalError error={Object.assign(new Error('layout failed'), { digest: '99' })} reset={reset} />);

  expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/en');
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(reset).toHaveBeenCalledOnce();
  const report = JSON.parse(fetched.mock.calls[0]?.[1].body ?? '') as Record<string, string>;
  expect(report).toMatchObject({ message: 'layout failed', code: 'PAGE_CRASH' });
  expect(report.detail).toMatch(/^99\n/);
});
