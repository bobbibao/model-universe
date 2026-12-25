'use client';

import { useTranslations } from 'next-intl';
import { ContactIcon } from '@/components/contact-icon';
import { CONTACT } from '@/lib/contact';

/** Whom to call when the checkout gets stuck: the floating button is hidden beside the bag. */
export const CartContactHelp = () => {
  const t = useTranslations('contactHub');
  return (
    <div className="ch-cart-help">
      <p>{t('cartHelp', { phone: CONTACT.phoneDisplay })}</p>
      <div className="ch-product-help-actions">
        <a className="ch-pill" href={CONTACT.tel}>
          <span className="ch-pill-phone">
            <ContactIcon name="phone" size={15} />
          </span>
          {t('call')}
        </a>
        <a className="ch-pill" href={CONTACT.zalo} target="_blank" rel="noopener noreferrer">
          <ContactIcon name="zalo" size={28} />
          {t('zalo')}
        </a>
      </div>
    </div>
  );
};
