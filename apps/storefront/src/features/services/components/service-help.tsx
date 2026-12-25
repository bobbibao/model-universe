'use client';

import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { CONTACT } from '@/lib/contact';

/** For a question that the page does not answer. */
export const ServiceHelp = ({ className = '' }: { readonly className?: string }) => {
  const t = useTranslations('serviceGuide');
  return (
    <div className={`faq-help ${className}`.trim()}>
      <strong>{t('faqHelpTitle')}</strong>
      <p>{t('faqHelpText', { hours: CONTACT.hours })}</p>
      <div className="faq-help-actions">
        <a className="is-primary" href={CONTACT.zalo} target="_blank" rel="noopener noreferrer">
          {t('guestZalo')}
        </a>
        <a href={CONTACT.tel}>{t('guestCall', { phone: CONTACT.phoneDisplay })}</a>
        <Link className="is-link" href="/contact">
          {t('faqContact')} →
        </Link>
      </div>
    </div>
  );
};
