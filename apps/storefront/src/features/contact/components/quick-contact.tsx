'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { ContactIcon } from '@/components/icons/contact-icon';
import { usePathname } from '@/i18n/navigation';
import { CONTACT } from '@/lib/shop/contact';
import '@/features/contact/components/contact.css';

/** Pages that show the channels themselves, or keep the foot of the window for their own actions. */
const HIDDEN_ON = /^\/(?:contact|cart|assistant|thank-you)(?:\/|$)/;

/** A button on the pages that opens the ways to reach the shop. */
export const QuickContact = () => {
  const t = useTranslations('contactHub');
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      setIsOpen(false);
      toggle.current?.focus();
    };
    const closeOutside = (event: Event): void => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setIsOpen(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
    };
  }, [isOpen]);

  if (HIDDEN_ON.test(pathname)) return null;
  return (
    <div
      ref={root}
      className={`ch-fab${pathname.startsWith('/san-pham/') ? ' is-raised' : ''}`}
      data-open={String(isOpen)}
    >
      <button
        ref={toggle}
        type="button"
        className="ch-fab-toggle"
        aria-expanded={isOpen}
        aria-controls="quick-contact"
        aria-label={t(isOpen ? 'floatingClose' : 'floatingOpen')}
        onClick={() => {
          setIsOpen(!isOpen);
        }}
      >
        <span className="ch-fab-ring">
          <ContactIcon name={isOpen ? 'close' : 'phone'} size={20} />
        </span>
        <span className="ch-fab-label">{t('floatingOpen')}</span>
      </button>
      {isOpen ? (
        <nav id="quick-contact" className="ch-fab-menu" aria-label={t('floatingOpen')}>
          <a href={CONTACT.tel}>
            <span className="ch-fab-phone">
              <ContactIcon name="phone" size={18} />
            </span>
            <span>
              <strong>{t('callHotline')}</strong>
              <small>{CONTACT.phoneDisplay}</small>
            </span>
          </a>
          <a href={CONTACT.zalo} target="_blank" rel="noopener noreferrer">
            <ContactIcon name="zalo" size={36} />
            <span>
              <strong>{t('chatZalo')}</strong>
              <small>{t('fastestReply')}</small>
            </span>
          </a>
          <a href={CONTACT.messenger} target="_blank" rel="noopener noreferrer">
            <ContactIcon name="messenger" size={36} />
            <span>
              <strong>{t('chatMessenger')}</strong>
              <small>{t('openHours', { hours: CONTACT.hours })}</small>
            </span>
          </a>
        </nav>
      ) : null}
    </div>
  );
};
