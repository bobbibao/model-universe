'use client';

import { Button, EmptyState } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useShownProblem } from '@/features/account/use-account-problem';
import { Link } from '@/i18n/navigation';
import { ApiProblem } from '@/lib/visitor-api';

export interface IOrderProblemProps {
  /** Without one the address names no order at all. */
  readonly error?: unknown;
  readonly onRetry?: () => Promise<void>;
}

/** Instead of an order: it is not one of this customer, or it could not be loaded. */
export const OrderProblem = ({ error, onRetry }: IOrderProblemProps) => {
  const t = useTranslations('orders');
  const problem = useShownProblem(error);
  const isUnknown = error === undefined || (error instanceof ApiProblem && error.isNotFound);

  return (
    <EmptyState
      iconName="alert"
      title={isUnknown ? t('noOrder') : problem}
      action={
        isUnknown || !onRetry ? (
          <Button asChild>
            <Link href="/order-history">{t('allOrders')}</Link>
          </Button>
        ) : (
          <Button
            type="button"
            onClick={() => {
              void onRetry();
            }}
          >
            {t('retry')}
          </Button>
        )
      }
    />
  );
};
