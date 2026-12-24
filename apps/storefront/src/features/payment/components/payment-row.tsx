'use client';

import { Button, Icon } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useCopy } from '@/lib/use-copy';

export interface IPaymentRowProps {
  readonly label: string;
  readonly value: string;
  /** What is copied: an amount without the signs a bank app does not take. */
  readonly copied?: string;
}

/** One line of what the customer has to type into a bank app. */
export const PaymentRow = ({ label, value, copied }: IPaymentRowProps) => {
  const t = useTranslations('payment');
  const copy = useCopy();
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-1.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="col-start-1 font-semibold wrap-anywhere text-ink tabular-nums">{value}</dd>
      {copied === undefined ? null : (
        <dd className="col-start-2 row-span-2 row-start-1">
          <Button
            type="button"
            variant="ghost"
            aria-label={t('copy', { label })}
            onClick={() => {
              copy(copied, t('copied', { label }), t('copyFailed', { label }));
            }}
          >
            <Icon name="copy" size={16} />
            {t('copyShort')}
          </Button>
        </dd>
      )}
    </div>
  );
};
