import { render, type RenderResult } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { expect } from 'vitest';
import { ToastHost } from '@/components/feedback/toast';
import { SavedProductsProvider } from '@/features/saved/components/saved-products';
import { getClientMessages } from '@/i18n/messages';

/** Renders what a page returns, with the texts the layout gives to client components. */
export const renderPage = (page: ReactNode, locale: 'vi' | 'en' = 'vi'): RenderResult =>
  render(
    <NextIntlClientProvider locale={locale} messages={getClientMessages(locale)} timeZone="Asia/Ho_Chi_Minh">
      <SavedProductsProvider>{page}</SavedProductsProvider>
      <ToastHost closeLabel="Đóng thông báo" />
    </NextIntlClientProvider>,
  );

export const readProductSchema = (container: HTMLElement): Record<string, unknown> => {
  const scripts = container.querySelectorAll('script[type="application/ld+json"]');
  const schemas = Array.from(scripts, (script): unknown => JSON.parse(script.textContent));
  expect(schemas).toMatchObject([
    { '@context': 'https://schema.org', '@type': 'Product' },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList' },
  ]);
  return schemas[0] as Record<string, unknown>;
};
