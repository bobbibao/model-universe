'use client';

import { RETURN_WINDOW_DAYS } from '@mu/domain';
import { Icon } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';

const OWN_SERVICES = ['sell', 'trade', 'pawn'] as const;

/** For somebody who has this model already: each way starts with it chosen. */
export const OwnModelLinks = ({ productId }: { readonly productId: number }) => {
  const t = useTranslations('product');
  return (
    <nav aria-label={t('own.title')} className="flex flex-wrap items-center gap-x-4 text-sm">
      <span className="font-medium text-ink">{t('own.title')}</span>
      {OWN_SERVICES.map((service) => (
        <Link
          key={service}
          href={`/services/${service}?mau=${String(productId)}`}
          className="inline-flex min-h-11 items-center font-semibold text-brand hover:underline"
        >
          {t(`own.${service}`)}
        </Link>
      ))}
    </nav>
  );
};

const PROMISES = [
  { key: 'delivery', iconName: 'truck' },
  { key: 'payment', iconName: 'coin' },
  { key: 'returns', iconName: 'package' },
] as const;

export const ShoppingPromises = () => {
  const t = useTranslations('product');
  return (
    <ul aria-label={t('promises.title')} className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
      {PROMISES.map(({ key, iconName }) => (
        <li key={key} className="flex gap-2.5 rounded-control bg-paper p-3">
          <Icon name={iconName} size={18} className="mt-0.5 shrink-0 text-brand" />
          <p className="text-xs leading-5 text-muted">
            <strong className="block text-sm font-semibold text-ink">{t(`promises.${key}`)}</strong>
            {t(`promises.${key}Note`, { days: RETURN_WINDOW_DAYS })}
          </p>
        </li>
      ))}
    </ul>
  );
};
