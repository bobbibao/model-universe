import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorPage } from '../src/app/error-page';
import { PageProblem } from '../src/app/page-problem';
import { ApiProblem } from '../src/lib/api/api-problem';

const Crash = ({ error }: { readonly error: unknown }): never => {
  throw error;
};

const renderWithRoute = (errorElement: React.ReactElement, error: unknown, path = '/orders/42') => {
  const router = createMemoryRouter(
    [
      {
        path: '*',
        element: <Crash error={error} />,
        errorElement,
      },
    ],
    { initialEntries: [path] },
  );
  return render(<RouterProvider router={router} />);
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('admin error boundaries and reporting', () => {
  it('reports an unexpected page crash, shows its reference calmly, and offers a way back', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fetched = vi.fn<(url: string, init: { readonly body: string }) => Promise<void>>().mockResolvedValue();
    vi.stubGlobal('fetch', fetched);
    window.history.replaceState({}, '', '/admin/orders/42?secret=123');

    renderWithRoute(<PageProblem />, new TypeError("Cannot read properties of undefined (reading 'name')"));

    const shown = await screen.findByText(/^Mã lỗi: /);
    expect(fetched).toHaveBeenCalledTimes(1);
    const [url, init] = fetched.mock.calls[0] ?? [];
    expect(url).toBe('/api/v1/client-errors');
    const report = JSON.parse(init?.body ?? '{}') as Record<string, string>;
    expect(report).toMatchObject({
      message: "Cannot read properties of undefined (reading 'name')",
      page: '/admin/orders/42',
      code: 'PAGE_CRASH',
    });
    expect(report.ref).toMatch(/^[A-Z2-9]{6}$/);
    expect(shown).toHaveTextContent(`Mã lỗi: ${report.ref}`);
    expect(document.body).not.toHaveTextContent('undefined');
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Về trang chủ' })).toHaveAttribute('href', '/');
  });

  it('stays calm when sending the client-error report fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fetched = vi.fn().mockRejectedValue(new Error('offline'));
    vi.stubGlobal('fetch', fetched);

    renderWithRoute(<ErrorPage />, new Error('Unexpected root render boom'));

    expect(await screen.findByText(/^Mã lỗi: /)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Đã có lỗi xảy ra' })).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('Unexpected root render boom');
    expect(screen.getByRole('link', { name: 'Về trang chủ' })).toHaveAttribute('href', '/');
  });

  it('does not report API refusals or lost network connections', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fetched = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('fetch', fetched);

    const apiError = new ApiProblem(new Response(null, { status: 404 }), {
      error: 'Not found',
      code: 'not_found',
    });
    const first = renderWithRoute(<PageProblem />, apiError);
    expect(await screen.findByRole('heading', { level: 1, name: 'Không tìm thấy' })).toBeInTheDocument();
    expect(screen.queryByText(/^Mã lỗi: /)).not.toBeInTheDocument();
    expect(fetched).not.toHaveBeenCalled();
    first.unmount();

    const second = renderWithRoute(<PageProblem />, new TypeError('Failed to fetch'));
    expect(await screen.findByText(/Không kết nối được với máy chủ/)).toBeInTheDocument();
    expect(screen.queryByText(/^Mã lỗi: /)).not.toBeInTheDocument();
    expect(fetched).not.toHaveBeenCalled();
    second.unmount();

    const abortError = Object.assign(new Error('Aborted'), { name: 'AbortError' });
    renderWithRoute(<PageProblem />, abortError);
    expect(await screen.findByRole('heading', { level: 1, name: 'Chưa tải được trang này' })).toBeInTheDocument();
    expect(screen.queryByText(/^Mã lỗi: /)).not.toBeInTheDocument();
    expect(fetched).not.toHaveBeenCalled();
  });
});
