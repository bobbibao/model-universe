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
    <div className="flex items-center justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <dt className="text-xs text-muted">{label}</dt>
        <dd className="font-semibold wrap-anywhere text-ink tabular-nums">{value}</dd>
      </div>
      {copied === undefined ? null : (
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
      )}
    </div>
  );
};
