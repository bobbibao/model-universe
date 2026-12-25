import type { ReactNode } from 'react';
import { ToastHost } from '@/components/toast';
import { AssistantLauncherIsland } from '@/features/assistant/islands/assistant-launcher.island';
import { ConsentBannerIsland } from '@/features/consent/islands/consent-banner.island';
import { MarketingTagsIsland } from '@/features/consent/islands/marketing-tags.island';
import { hasTags } from '@/features/consent/tags';
import { QuickContactIsland } from '@/features/contact/islands/quick-contact.island';
import { RewardCelebrationIsland } from '@/features/loyalty/islands/reward-celebration.island';
import { ReviewReminderIsland } from '@/features/reviews/islands/review-reminder.island';
import { SaleSplashIsland } from '@/features/sales/islands/sale-splash.island';
import type { Locale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { getStorefrontEnv } from '@/lib/env';
import { BrandedScrollbarIsland } from '../islands/branded-scrollbar.island';
import { StoreHeaderIsland } from '../islands/store-header.island';
import { StoreFooter } from './store-footer';

export interface IStorefrontShellProps {
  readonly locale: Locale;
  readonly children: ReactNode;
}

/** The frame around every page. */
export const StorefrontShell = ({ locale, children }: IStorefrontShellProps) => {
  const t = textsFor(locale, 'shell');
  const tAssistant = textsFor(locale, 'assistant');
  const { hasAssistant, tagIds } = getStorefrontEnv();

  return (
    <>
      <div className="mu-shell flex min-h-screen flex-col">
        <PageTexts locale={locale} namespaces={['nav']}>
          <StoreHeaderIsland locale={locale} hasAssistant={hasAssistant} />
        </PageTexts>
        <main id="main" className="flex-1">
          {children}
        </main>
        <StoreFooter locale={locale} />
        <PageTexts locale={locale} namespaces={['contactHub']}>
          <QuickContactIsland />
        </PageTexts>
        <PageTexts locale={locale} namespaces={['refusals', 'reviewForm', 'reviewRewards']}>
          <ReviewReminderIsland />
        </PageTexts>
        <RewardCelebrationIsland />
        <SaleSplashIsland />
        {hasTags(tagIds) ? (
          <>
            <MarketingTagsIsland ids={tagIds} />
            <ConsentBannerIsland />
          </>
        ) : null}
      </div>
      {hasAssistant ? (
        <AssistantLauncherIsland
          locale={locale}
          label={tAssistant('launcher')}
          note={tAssistant('launcherNote')}
          openLabel={tAssistant('open')}
        />
      ) : null}
      <ToastHost closeLabel={t('closeToast')} />
      <BrandedScrollbarIsland label={t('scrollPage')} />
    </>
  );
};
