import type { ReactNode } from 'react';
import { ToastHost } from '@/components/feedback/toast';
import { AssistantLauncher } from '@/features/assistant/components/assistant-launcher';
import { ConsentBanner } from '@/features/consent/components/consent-banner';
import { MarketingTags } from '@/features/consent/components/marketing-tags';
import { hasTags } from '@/features/consent/utils/tags';
import { QuickContact } from '@/features/contact/components/quick-contact';
import { RewardCelebration } from '@/features/loyalty/components/reward-celebration';
import { ReviewReminder } from '@/features/reviews/components/review-reminder';
import { SaleSplash } from '@/features/sales/components/sale-splash';
import type { Locale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { textsFor } from '@/i18n/texts';
import { getStorefrontEnv } from '@/lib/shop/env';
import { BrandedScrollbar } from './branded-scrollbar';
import { StoreHeader } from './store-header';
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
          <StoreHeader locale={locale} hasAssistant={hasAssistant} />
        </PageTexts>
        <main id="main" className="flex-1">
          {children}
        </main>
        <StoreFooter locale={locale} />
        <PageTexts locale={locale} namespaces={['contactHub']}>
          <QuickContact />
        </PageTexts>
        <PageTexts locale={locale} namespaces={['refusals', 'reviewForm', 'reviewRewards']}>
          <ReviewReminder />
        </PageTexts>
        <RewardCelebration />
        <SaleSplash />
        {hasTags(tagIds) ? (
          <>
            <MarketingTags ids={tagIds} />
            <ConsentBanner />
          </>
        ) : null}
      </div>
      {hasAssistant ? (
        <AssistantLauncher
          locale={locale}
          label={tAssistant('launcher')}
          note={tAssistant('launcherNote')}
          openLabel={tAssistant('open')}
        />
      ) : null}
      <ToastHost closeLabel={t('closeToast')} />
      <BrandedScrollbar label={t('scrollPage')} />
    </>
  );
};
