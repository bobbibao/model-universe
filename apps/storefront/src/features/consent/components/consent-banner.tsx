'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { type IConsent, readConsent, saveConsent, setIsAsking, useConsent, useIsAsking } from '../utils/consent';

const NONE: IConsent = { analytics: false, marketing: false };
const ALL: IConsent = { analytics: true, marketing: true };
const KINDS = ['analytics', 'marketing'] as const;
const GREEN =
  'rounded-md bg-brand px-4 py-2 font-semibold text-brand-ink hover:bg-brand-hover max-[640px]:min-h-11 max-[640px]:flex-1';

/** Asks before the shop measures its ads (Decree 13/2023/ND-CP). Refusing takes as many presses as agreeing. */
export const ConsentBanner = () => {
  const t = useTranslations('cookieConsent');
  const consent = useConsent();
  const isAskedAgain = useIsAsking();
  const banner = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [isChoosing, setIsChoosing] = useState(false);
  const [choice, setChoice] = useState(NONE);

  const restoreFocus = (): void => {
    const previous = opener.current;
    opener.current = null;
    if (previous?.isConnected) previous.focus();
  };

  useEffect(() => {
    if (!isAskedAgain) return undefined;
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setChoice(readConsent() ?? NONE);
    setIsChoosing(true);
    banner.current?.focus();
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      setIsChoosing(false);
      setIsAsking(false);
      restoreFocus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isAskedAgain]);

  if (consent === undefined || (consent !== null && !isAskedAgain)) return null;
  const save = (chosen: IConsent): void => {
    setIsChoosing(false);
    setIsAsking(false);
    saveConsent(chosen);
    restoreFocus();
  };

  return (
    <div
      ref={banner}
      tabIndex={-1}
      role="dialog"
      data-consent
      aria-label={t('label')}
      className="fixed inset-x-0 bottom-0 z-99999 border-t border-stroke bg-white p-4 outline-none pb-[max(1rem,env(safe-area-inset-bottom))] shadow-default dark:border-store-card dark:bg-store-panel"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <p className="text-sm">{t('body')}</p>
        {isChoosing ? (
          <div className="flex flex-wrap items-center gap-4 text-sm">
            {KINDS.map((kind) => (
              <label key={kind} className="flex items-center gap-2 max-[640px]:min-h-11">
                <input
                  type="checkbox"
                  checked={choice[kind]}
                  onChange={(event) => {
                    setChoice({ ...choice, [kind]: event.target.checked });
                  }}
                />
                {t(kind)}
              </label>
            ))}
            <button
              type="button"
              onClick={() => {
                save(choice);
              }}
              className={GREEN}
            >
              {t('save')}
            </button>
          </div>
        ) : (
          <div className="flex shrink-0 flex-wrap gap-2 text-sm">
            <button
              type="button"
              onClick={() => {
                save(NONE);
              }}
              className="rounded-md border border-stroke px-4 py-2 font-medium max-[640px]:min-h-11 max-[640px]:flex-1 dark:border-store-card"
            >
              {t('decline')}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsChoosing(true);
              }}
              className="rounded-md px-4 py-2 font-medium hover:underline max-[640px]:min-h-11 max-[640px]:flex-1"
            >
              {t('customize')}
            </button>
            <button
              type="button"
              onClick={() => {
                save(ALL);
              }}
              className={GREEN}
            >
              {t('acceptAll')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
