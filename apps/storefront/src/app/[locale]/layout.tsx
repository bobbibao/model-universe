import { SHOP_TIME_ZONE } from '@mu/ui';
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
import { getClientMessages } from '@/i18n/messages';
import { getStorefrontEnv } from '@/lib/env';
import { buildRootMetadata } from '@/seo/metadata';
import '@/styles/satoshi.css';
import '@/styles/brand-tokens.css';
import '@/styles/style.css';
import 'react-toastify/dist/ReactToastify.css';
import '@/styles/toast-custom.css';
import '@/styles/customer-assistant.css';
import '@/styles/model-universe.css';
import '@/styles/collector-studio.css';
import '@/styles/catalog-controls.css';
import '@/styles/workspace-controls.css';
import '@/styles/commerce-workspace.css';
import '@/styles/store-workspaces.css';
import '@/styles/checkout-payment.css';
import '@/styles/promotions.css';
import '@/styles/product-conditions.css';
import '@/styles/commerce-experience.css';
import '@/styles/review-rewards.css';
import '@/styles/reward-celebration.css';
import '@/styles/sale-splash.css';
import '@/styles/order-line-price.css';
import '@/styles/mobile-polish.css';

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

export function generateMetadata(): Metadata {
  return buildRootMetadata(getStorefrontEnv());
}

export function generateStaticParams(): { locale: string }[] {
  return LOCALES.map((locale) => ({ locale }));
}

export default async function LocaleRootLayout({
  children,
  params,
}: {
  readonly children: ReactNode;
  readonly params: Promise<{ readonly locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return (
    <html lang={locale} suppressHydrationWarning data-scroll-behavior="smooth" className={uiFont.variable}>
      <body id="workspace-page" suppressHydrationWarning>
        <NextIntlClientProvider locale={locale} messages={getClientMessages(locale)} timeZone={SHOP_TIME_ZONE}>
          <AttributionIsland />
          <SessionProvider>
            <SavedProductsProvider>
              <AssistantProvider>
                <ResizedImages>
                  <StorefrontShell locale={locale}>{children}</StorefrontShell>
                </ResizedImages>
              </AssistantProvider>
            </SavedProductsProvider>
          </SessionProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
