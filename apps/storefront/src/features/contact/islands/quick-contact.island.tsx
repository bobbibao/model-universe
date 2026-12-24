'use client';

import { Icon } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { ChannelMark } from '@/features/shell/components/channel-mark';
import { usePathname } from '@/i18n/navigation';
import { CONTACT } from '@/lib/contact';
import { QUICK_CHANNELS } from '../data';

/** Pages that show the channels themselves, or keep the foot of the window for their own actions. */
const HIDDEN_ON = /^\/(?:contact|cart|assistant|thank-you)(?:\/|$)/;

/** A button on the pages that opens the ways to reach the shop. */
export const QuickContactIsland = () => {
  const t = useTranslations('quickContact');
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
  const notes = {
    phone: CONTACT.phoneDisplay,
    zalo: t('fastestReply'),
    messenger: t('openHours', { hours: CONTACT.hours }),
  } as const;

  return (
    // On a phone the reminder to review takes this place until it is answered.
    <div ref={root} className="flex flex-col items-end gap-3 max-sm:[html:has([data-reminder])_&]:hidden">
      {/* Before the menu, so that the next stop of the keyboard is its first line. */}
      <button
        ref={toggle}
        type="button"
        aria-expanded={isOpen}
        aria-controls="quick-contact"
        aria-label={t(isOpen ? 'close' : 'open')}
        onClick={() => {
          setIsOpen(!isOpen);
        }}
        className="order-2 inline-flex h-13 min-w-13 cursor-pointer items-center justify-center gap-2 rounded-full bg-brand-deep px-4 text-sm font-semibold text-white shadow-mu-md transition-colors hover:bg-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
      >
        <Icon name={isOpen ? 'close' : 'phone'} size={20} />
        <span className="hidden sm:inline">{t('open')}</span>
      </button>
      {isOpen ? (
        <nav
          id="quick-contact"
          aria-label={t('open')}
          className="order-1 w-64 rounded-panel border border-ivory-line bg-surface p-2 shadow-mu-md"
        >
          {QUICK_CHANNELS.map(({ key, href, mark, titleKey, isExternal }) => (
            <a
              key={key}
              href={href}
              {...(isExternal && { target: '_blank', rel: 'noopener noreferrer' })}
              className="flex min-h-14 items-center gap-3 rounded-control px-2.5 py-2 hover:bg-paper focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
            >
              {mark ? (
                <ChannelMark name={mark} size={36} />
              ) : (
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand text-white">
                  <Icon name="phone" size={18} />
                </span>
              )}
              <span className="min-w-0 text-sm">
                <strong className="block font-semibold text-navy-950">{t(titleKey)}</strong>
                <span className="block text-xs text-muted">{notes[key]}</span>
              </span>
            </a>
          ))}
        </nav>
      ) : null}
    </div>
  );
};
