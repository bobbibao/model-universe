import { screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import NotFound, { generateMetadata as notFoundMetadata } from '@/app/[locale]/not-found';
import { generateMetadata as saleNotFoundMetadata } from '@/app/[locale]/su-kien/[id]/not-found';
import { generateMetadata as globalNotFoundMetadata } from '@/app/global-not-found';
import { textsFor } from '@/i18n/texts';
import { renderPage } from './render-page';

vi.mock('next/font/google', () => ({ Be_Vietnam_Pro: () => ({ variable: '--font-ui' }) }));
vi.mock('next-intl/server', () => ({
  getLocale: () => Promise.resolve('vi'),
  getTranslations: (namespace: 'notFound' | 'sales') => Promise.resolve(textsFor('vi', namespace)),
}));
vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children }: { readonly href: string; readonly children: ReactNode }) => <a href={href}>{children}</a>,
}));

it('tells the visitor the page is missing and offers links home and to the shop', () => {
  renderPage(<NotFound />);

  expect(screen.getByRole('heading', { name: 'Không tìm thấy trang' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Về trang chủ' })).toHaveAttribute('href', '/');
  expect(screen.getByRole('link', { name: 'Xem sản phẩm' })).toHaveAttribute('href', '/cua-hang');
});

it('gives every not-found boundary its own title, description and noindex robots', async () => {
  expect(await notFoundMetadata()).toEqual({
    title: 'Không tìm thấy trang',
    description: 'Trang bạn tìm không tồn tại hoặc đã được di chuyển.',
    robots: { index: false, follow: false },
  });
  expect(await globalNotFoundMetadata()).toEqual({
    title: 'Không tìm thấy trang | Model Universe',
    description: 'Trang bạn tìm không tồn tại hoặc đã được di chuyển.',
    robots: { index: false, follow: false },
  });
  expect(await saleNotFoundMetadata()).toEqual({
    title: 'Không tìm thấy sự kiện',
    description: 'Sự kiện ưu đãi này đã kết thúc.',
    robots: { index: false, follow: false },
  });
});
