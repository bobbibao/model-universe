'use client';

import { Button, EmptyState, Icon, Skeleton } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useShownProblem } from '@/features/account/use-account-problem';
import { Link } from '@/i18n/navigation';
import { ApiProblem } from '@/lib/visitor-api';
import type { TradeInService } from '../trade-in';

export const AllRequestsLink = ({ service }: { readonly service: TradeInService }) => {
  const t = useTranslations('tradeIn');
  return (
    <Button asChild variant="secondary">
      <Link href={`/services/${service}`}>
        <Icon name="chevron-left" size={16} />
        {t('allRequests')}
      </Link>
    </Button>
  );
};

export interface IRequestFallbackProps {
  readonly service: TradeInService;
  readonly error: unknown;
  readonly onRetry: () => void;
}

/** What stands in the place of a request that is not there yet, or not at all. */
export const RequestFallback = ({ service, error, onRetry }: IRequestFallbackProps) => {
  const t = useTranslations('tradeIn');
  const problem = useShownProblem(error);

  if (problem === undefined)
    return (
      <div role="status">
        <span className="sr-only">{t('loading')}</span>
        <Skeleton className="h-80 rounded-panel" />
      </div>
    );
  const isUnknown = error instanceof ApiProblem && error.isNotFound;
  return (
    <EmptyState
      iconName="alert"
      title={isUnknown ? t('noRequest') : problem}
      action={
        isUnknown ? (
          <AllRequestsLink service={service} />
        ) : (
          <Button type="button" onClick={onRetry}>
            {t('retry')}
          </Button>
        )
      }
    />
  );
};
