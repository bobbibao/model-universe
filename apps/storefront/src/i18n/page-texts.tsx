import { NextIntlClientProvider } from 'next-intl';
import type { ComponentProps, ReactNode } from 'react';
import type { Locale } from './config';
import { getClientMessages } from './messages';

export interface IPageTextsProps {
  readonly locale: Locale;
  readonly namespaces: NonNullable<Parameters<typeof getClientMessages>[1]>;
  readonly children: ReactNode;
}

/** Gives the client components of one page the texts that the other pages do not load. */
export const PageTexts = ({ locale, namespaces, children }: IPageTextsProps) => {
  const messages: ComponentProps<typeof NextIntlClientProvider>['messages'] = getClientMessages(locale, namespaces);
  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      {children}
    </NextIntlClientProvider>
  );
};
