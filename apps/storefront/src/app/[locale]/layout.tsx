import { SHOP_TIME_ZONE } from '@mu/ui';
import type { Metadata, Viewport } from 'next';
import { Be_Vietnam_Pro } from 'next/font/google';
import { notFound } from 'next/navigation';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { AssistantProvider } from '@/features/assistant/components/assistant-provider';
import { ShopOffersProvider } from '@/features/promotions/components/shop-offers';
import { SavedProductsProvider } from '@/features/saved/components/saved-products';
import { SessionProvider } from '@/features/session/components/session-provider';
import { StorefrontShell } from '@/features/shell/components/storefront-shell';
import { Attribution } from '@/features/shell/components/attribution';
import { isLocale, LOCALES } from '@/i18n/config';
import { getClientMessages } from '@/i18n/messages';
import { getStorefrontEnv } from '@/lib/shop/env';
import { buildRootMetadata } from '@/seo/metadata';
import '@/styles/base/satoshi.css';
import '@/styles/base/brand-tokens.css';
import '@/styles/base/style.css';
import 'react-toastify/dist/ReactToastify.css';
import '@/styles/components/toast-custom.css';
import '@/features/assistant/styles/customer-assistant.css';
import '@/styles/shop/model-universe.css';
import '@/styles/shop/collector-studio.css';
import '@/styles/shop/catalog-controls.css';
import '@/styles/shop/workspace-controls.css';
import '@/styles/shop/commerce-workspace.css';
import '@/styles/shop/store-workspaces.css';
import '@/styles/shop/checkout-payment.css';
import '@/styles/shop/promotions.css';
import '@/styles/shop/product-conditions.css';
import '@/styles/shop/commerce-experience.css';
import '@/features/reviews/styles/review-rewards.css';
import '@/features/loyalty/styles/reward-celebration.css';
import '@/features/sales/styles/sale-splash.css';
import '@/styles/shop/order-line-price.css';
import '@/styles/shop/mobile-polish.css';
import '@/styles/shop/slow-phones.css';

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

export async function generateMetadata({
  params,
}: {
  readonly params: Promise<{ readonly locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return buildRootMetadata(getStorefrontEnv(), isLocale(locale) ? locale : 'vi');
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
          <Attribution />
          <SessionProvider>
            <SavedProductsProvider>
              <AssistantProvider>
                <ShopOffersProvider>
                  <StorefrontShell locale={locale}>{children}</StorefrontShell>
                </ShopOffersProvider>
              </AssistantProvider>
            </SavedProductsProvider>
          </SessionProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
