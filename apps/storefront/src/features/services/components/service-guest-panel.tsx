'use client';

import { useTranslations } from 'next-intl';
import { ContactIcon } from '@/components/icons/contact-icon';
import { Link } from '@/i18n/navigation';
import { CONTACT } from '@/lib/shop/contact';
import { type GuideServiceKey, SERVICE_FACTS } from '../utils/services';
import { useServiceFact } from '../hooks/use-service-fact';

const STEPS = [1, 2, 3, 4] as const;
const NUMBERS = {
  percent: SERVICE_FACTS.holdMinPercent,
  minDays: SERVICE_FACTS.holdMinDays,
  maxDays: SERVICE_FACTS.holdMaxDays,
} as const;

export interface IServiceGuestPanelProps {
  readonly service: GuideServiceKey;
  readonly signInHref: string;
  readonly signInLabel: string;
}

/** Who is not signed in reads how a service works, then signs in or asks first. */
export const ServiceGuestPanel = ({ service, signInHref, signInLabel }: IServiceGuestPanelProps) => {
  const t = useTranslations('serviceGuide');
  const fact = useServiceFact();
  return (
    <section className="sg-guest" aria-labelledby={`guest-${service}`}>
      <div className="sg-guest-main">
        <h2 id={`guest-${service}`}>{t('guestTitle')}</h2>
        <ol className="sg-steps">
          {STEPS.map((step) => (
            <li key={step}>
              <span className="sv-step">{String(step).padStart(2, '0')}</span>
              <span>{t(`${service}Step${step}`, NUMBERS)}</span>
            </li>
          ))}
        </ol>
      </div>
      <aside className="sg-guest-side">
        <ul className="sg-facts">
          <li>{fact(service)}</li>
          <li>{t(`${service}Fact2`)}</li>
        </ul>
        <p>{t('guestIntro')}</p>
        <div className="sg-guest-actions">
          <Link className="sg-button is-primary" href={signInHref}>
            {signInLabel}
          </Link>
          <a className="sg-button" href={CONTACT.zalo} target="_blank" rel="noopener noreferrer">
            <ContactIcon name="zalo" size={22} />
            {t('guestZalo')}
          </a>
          <a className="sg-button is-quiet" href={CONTACT.tel}>
            <ContactIcon name="phone" size={16} />
            {t('guestCall', { phone: CONTACT.phoneDisplay })}
          </a>
        </div>
      </aside>
    </section>
  );
};
