import { AnnouncementTicker, Icon, StoreLayout } from '@mu/ui';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { isEnglish, type Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { getAnnouncementItems, MOBILE_QUICK_NAV_ITEMS } from '../data';
import { StorefrontHeaderIsland } from '../islands/storefront-header.island';
import { StorefrontFooter } from './storefront-footer';

export interface IStorefrontShellProps {
  readonly locale: Locale;
  readonly children: ReactNode;
}

export const StorefrontShell = async ({ locale, children }: IStorefrontShellProps) => {
  const [tNav, tContact] = await Promise.all([
    getTranslations({ locale, namespace: 'nav' }),
    getTranslations({ locale, namespace: 'contactHub' }),
  ]);

  const isEn = isEnglish(locale);
  const tickerItems = getAnnouncementItems(locale);

  const mobileLabels = {
    home: tNav('home'),
    mobileShop: tNav('mobileShop'),
    servicesShort: tNav('servicesShort'),
    contact: tNav('contact'),
  } as const;

  return (
    <StoreLayout
      skipToContentLabel={isEn ? 'Skip to main content' : 'Chuyển tới nội dung chính'}
      announcementBar={
        <AnnouncementTicker items={tickerItems} ariaLabel={isEn ? 'Shop promises' : 'Cam kết của shop'} />
      }
      header={
        <StorefrontHeaderIsland
          locale={locale}
          labels={{
            navCatalog: tNav('catalogShort'),
            navOffers: tNav('offers'),
            navServices: tNav('servicesShort'),
            navGuides: tContact('footerGuides'),
            navSearch: tNav('search'),
            navContact: tNav('contact'),
            mainNav: tNav('mainNav'),
            menuNav: tNav('menuNav'),
            menu: tNav('menu'),
            closeMenu: isEn ? 'Close menu' : 'Đóng menu',
            languageSwitch: locale === 'vi' ? 'Switch to English' : 'Chuyển sang tiếng Việt',
          }}
        />
      }
      footer={<StorefrontFooter locale={locale} />}
      mobileNav={
        <nav aria-label={tNav('quickNav')} className="grid grid-cols-4 px-2 py-1.5">
          {MOBILE_QUICK_NAV_ITEMS.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              className="flex min-h-11 flex-col items-center justify-center gap-1 rounded-control text-[11px] font-medium text-ink transition-colors hover:bg-fill/60 hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <Icon name={item.iconName} size={18} />
              <span>{mobileLabels[item.key]}</span>
            </Link>
          ))}
        </nav>
      }
    >
      {children}
    </StoreLayout>
  );
};
