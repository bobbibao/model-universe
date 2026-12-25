import { SHOP_TIME_ZONE, ToastProvider } from '@mu/ui';
import type { Metadata, Viewport } from 'next';
import { Be_Vietnam_Pro } from 'next/font/google';
import { notFound } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { AssistantProvider } from '@/features/assistant/islands/assistant-provider.island';
import { SavedProductsProvider } from '@/features/saved/islands/saved-products.island';
import { SessionProvider } from '@/features/session/islands/session-provider.island';
import { StorefrontShell } from '@/features/shell/components/storefront-shell';
import { AttributionIsland } from '@/features/shell/islands/attribution.island';
import { ResizedImages } from '@/features/shell/islands/resized-images.island';
import { isLocale, LOCALES } from '@/i18n/config';
import { textsFor } from '@/i18n/texts';
import { getClientMessages } from '@/i18n/messages';
import { getStorefrontEnv } from '@/lib/env';
import { buildRootMetadata } from '@/seo/metadata';
import '../globals.css';

// Be Vietnam Pro draws all Vietnamese diacritics without system fallback; self-hosted by next/font at build time.
const uiFont = Be_Vietnam_Pro({
  subsets: ['vietnamese', 'latin'],
  weight: ['400', '500', '600'],
  display: 'swap',
  variable: '--font-ui',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#102a43',
};

interface ILocaleParams {
  readonly params: Promise<{ readonly locale: string }>;
}

export async function generateMetadata({ params }: ILocaleParams): Promise<Metadata> {
  return buildRootMetadata(getStorefrontEnv(), (await params).locale);
}

export function generateStaticParams(): { locale: string }[] {
  return LOCALES.map((locale) => ({ locale }));
}

export default async function LocaleRootLayout({ children, params }: ILocaleParams & { readonly children: ReactNode }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const tShell = textsFor(locale, 'shell');

  return (
    <html lang={locale} suppressHydrationWarning data-scroll-behavior="smooth" className={uiFont.variable}>
      <body suppressHydrationWarning className="min-h-screen bg-paper font-sans text-ink antialiased">
        <NextIntlClientProvider locale={locale} messages={getClientMessages(locale)} timeZone={SHOP_TIME_ZONE}>
          <AttributionIsland />
          <ToastProvider viewportLabel={tShell('notices')} closeLabel={tShell('closeNotice')}>
            <SessionProvider>
              <SavedProductsProvider>
                <AssistantProvider>
                  <ResizedImages>
                    <StorefrontShell locale={locale}>{children}</StorefrontShell>
                  </ResizedImages>
                </AssistantProvider>
              </SavedProductsProvider>
            </SessionProvider>
          </ToastProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
