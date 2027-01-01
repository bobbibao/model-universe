import type { ReactNode } from 'react';
import { ToastHost } from '@/components/feedback/toast';
import { AssistantLauncher } from '@/features/assistant/components/assistant-launcher';
import { AssistantWindow } from '@/features/assistant/components/assistant-window';
import { ConsentBanner } from '@/features/consent/components/consent-banner';
import { MarketingTags } from '@/features/consent/components/marketing-tags';
import { hasTags } from '@/features/consent/utils/tags';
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
        <a
          href="#main"
          className="mu-skip-link sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:inline-flex focus:min-h-11 focus:items-center focus:rounded-lg focus:bg-[var(--mu-navy-950)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-md focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-[var(--mu-emerald)]"
        >
          {t('skipToContent')}
        </a>
        <PageTexts locale={locale} namespaces={['nav']}>
          <StoreHeader locale={locale} hasAssistant={hasAssistant} />
        </PageTexts>
        <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
          {children}
        </main>
        <StoreFooter locale={locale} />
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
        <>
          <AssistantLauncher label={tAssistant('launcher')} />
          <AssistantWindow locale={locale} />
        </>
      ) : null}
      <ToastHost closeLabel={t('closeToast')} />
      <BrandedScrollbar label={t('scrollPage')} />
    </>
  );
};
