import { LineIcon } from '@/components/icons/line-icon';
import type { Locale } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import { textsFor } from '@/i18n/texts';
import { serviceFact } from '../utils/data';
import { COLLECTOR_SERVICES } from '../utils/services';
import '../styles/service-guide.css';

export interface IServiceIndexProps {
  readonly locale: Locale;
  readonly services?: typeof COLLECTOR_SERVICES;
}

/** Each service in a row: its number, what it does, the one thing to know about it, and the way in. */
export const ServiceIndex = ({ locale, services = COLLECTOR_SERVICES }: IServiceIndexProps) => {
  const t = textsFor(locale, 'experience');
  const tGuide = textsFor(locale, 'serviceGuide');
  return (
    <ul className="sv-index">
      {services.map(({ key, route }, index) => (
        <li key={key}>
          <Link href={route} className="sv-row">
            <span className="sv-num" aria-hidden="true">
              {String(index + 1).padStart(2, '0')}
            </span>
            <span className="sv-name">
              <strong>{t(`serviceNames.${key}`)}</strong>
              <span>{t(`serviceSummary.${key}`)}</span>
            </span>
            <span className="sv-fact">{serviceFact(locale, key)}</span>
            <span className="sv-go">
              {tGuide('start')}
              <LineIcon name="arrow" size={16} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
};
