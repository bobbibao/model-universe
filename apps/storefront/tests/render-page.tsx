import { render, type RenderResult } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { getClientMessages } from '@/i18n/messages';

/** Renders what a page returns, with the texts the layout gives to client components. */
export const renderPage = (page: ReactNode, locale: 'vi' | 'en' = 'vi'): RenderResult =>
  render(
    <NextIntlClientProvider locale={locale} messages={getClientMessages(locale)} timeZone="Asia/Ho_Chi_Minh">
      {page}
    </NextIntlClientProvider>,
  );
