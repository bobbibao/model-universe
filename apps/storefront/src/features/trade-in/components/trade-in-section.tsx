import { Skeleton } from '@mu/ui';
import { Suspense } from 'react';
import type { Locale } from '@/i18n/config';
import { PageTexts } from '@/i18n/page-texts';
import { TradeInWorkspaceIsland } from '../islands/trade-in-workspace.island';
import type { TradeInService } from '../trade-in';

export interface ITradeInSectionProps {
  readonly locale: Locale;
  readonly service: TradeInService;
}

/** The part of a service page where customers send units and follow them. The rest of the page stays static. */
export const TradeInSection = ({ locale, service }: ITradeInSectionProps) => (
  <PageTexts locale={locale} namespaces={['account', 'payment', 'refusals', 'requests', 'tradeIn']}>
    <Suspense fallback={<Skeleton className="h-64 rounded-panel" />}>
      <TradeInWorkspaceIsland service={service} />
    </Suspense>
  </PageTexts>
);
