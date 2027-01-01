'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { ContactIcon } from '@/components/icons/contact-icon';
import { CONTACT, isShopOpen } from '@/lib/shop/contact';

const CHECK_MS = 60_000;

/** The server does not know the clock of the visitor, so the browser says whether the shop is open. */
export const ShopStatus = () => {
  const t = useTranslations('contactHub');
  const [isOpen, setIsOpen] = useState<boolean>();

  useEffect(() => {
    const check = (): void => {
      setIsOpen(isShopOpen());
    };
    check();
    const timer = globalThis.setInterval(check, CHECK_MS);
    return () => {
      globalThis.clearInterval(timer);
    };
  }, []);

  return (
    <p className="ch-status" data-open={isOpen}>
      <span className="ch-status-dot" aria-hidden="true" />
      {isOpen === undefined ? null : t(isOpen ? 'openNow' : 'closedNow')}
      <span className="ch-status-hours">
        <ContactIcon name="clock" size={14} />
        {t('openHours', { hours: CONTACT.hours })}
      </span>
    </p>
  );
};
