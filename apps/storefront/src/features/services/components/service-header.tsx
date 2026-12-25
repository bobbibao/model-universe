'use client';

import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { COLLECTOR_SERVICES, type CollectorServiceKey } from '../utils/services';
import './service-guide.css';

export interface IServiceHeaderProps {
  readonly service: CollectorServiceKey;
  readonly title: string;
}

/** The head of the page of a service, with the ways to the other services. */
export const ServiceHeader = ({ service, title }: IServiceHeaderProps) => {
  const t = useTranslations('experience');
  return (
    <header className="sv-page-head">
      <Link href="/services" className="sv-back">
        ← {t('collectorServices')}
      </Link>
      <h1>{title}</h1>
      <p>{t(`serviceSummary.${service}`)}</p>
      <nav className="sv-switcher" aria-label={t('collectorServices')}>
        {COLLECTOR_SERVICES.map(({ key, route }) => (
          <Link key={key} href={route} aria-current={key === service ? 'page' : undefined}>
            {t(`serviceNames.${key}`)}
          </Link>
        ))}
      </nav>
    </header>
  );
};
