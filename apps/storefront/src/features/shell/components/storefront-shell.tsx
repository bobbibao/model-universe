import { AnnouncementTicker, Icon, StoreLayout } from '@mu/ui';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { AssistantLauncherIsland } from '@/features/assistant/islands/assistant-launcher.island';
import { ConsentBannerIsland } from '@/features/consent/islands/consent-banner.island';
import { MarketingTagsIsland } from '@/features/consent/islands/marketing-tags.island';
import { hasTags } from '@/features/consent/tags';
import { QuickContactIsland } from '@/features/contact/islands/quick-contact.island';
import { AwayRewardsIsland } from '@/features/loyalty/islands/away-rewards.island';
import { ReviewReminderIsland } from '@/features/reviews/islands/review-reminder.island';
import { SaleSplashIsland } from '@/features/sales/islands/sale-splash.island';
import { type Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { textsFor } from '@/i18n/texts';
import { getStorefrontEnv } from '@/lib/env';
import { getAnnouncementItems } from '../data';
import { MOBILE_QUICK_NAV_ITEMS } from '../nav-routes';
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

  const t = textsFor(locale, 'shell');
  const tAssistant = textsFor(locale, 'assistant');
  const { hasAssistant, tagIds } = getStorefrontEnv();
  const tickerItems = getAnnouncementItems(locale);

  const mobileLabels = {
    home: tNav('home'),
    mobileShop: tNav('mobileShop'),
    servicesShort: tNav('servicesShort'),
    contact: tNav('contact'),
    account: tNav('account'),
  } as const;

  return (
    <StoreLayout
      skipToContentLabel={t('skipToContent')}
      announcementBar={
        <AnnouncementTicker
          items={tickerItems}
          ariaLabel={t('promises')}
          pauseLabel={t('pauseMotion')}
          playLabel={t('playMotion')}
        />
      }
      header={
        <StorefrontHeaderIsland
          locale={locale}
          labels={{
            navCatalog: tNav('catalogShort'),
            navOffers: tNav('offers'),
            navServices: tNav('servicesShort'),
            navGuides: tContact('footerGuides'),
            navAssistant: hasAssistant ? tNav('assistantShort') : undefined,
            navSearch: tNav('search'),
            navSaved: tNav('saved'),
            navContact: tNav('contact'),
            navSignIn: tNav('signin'),
            navAccount: tNav('account'),
            navCart: tNav('cart'),
            mainNav: tNav('mainNav'),
            menuNav: tNav('menuNav'),
            menu: tNav('menu'),
            closeMenu: t('closeMenu'),
            languageSwitch: locale === 'vi' ? 'EN: switch to English' : 'VI: chuyển sang tiếng Việt',
          }}
        />
      }
      footer={<StorefrontFooter locale={locale} />}
      floatingSlot={
        <>
          <ReviewReminderIsland />
          <div className="pointer-events-none fixed right-4 bottom-22 z-40 flex flex-col items-end gap-3 *:pointer-events-auto [html:has([data-consent])_&]:hidden lg:right-6 lg:bottom-6">
            <QuickContactIsland />
            {hasAssistant ? (
              <AssistantLauncherIsland locale={locale} label={tAssistant('launcher')} openLabel={tAssistant('open')} />
            ) : null}
          </div>
          <AwayRewardsIsland />
          <SaleSplashIsland />
          {hasTags(tagIds) ? (
            <>
              <MarketingTagsIsland ids={tagIds} />
              <ConsentBannerIsland />
            </>
          ) : null}
        </>
      }
      mobileNav={
        <nav aria-label={tNav('quickNav')} className="grid grid-cols-5 px-2 py-1.5">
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
