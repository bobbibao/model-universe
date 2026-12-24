'use client';

import { Button, Checkbox } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { type IConsent, readConsent, saveConsent, setIsAsking, useConsent, useIsAsking } from '../consent';

const NONE: IConsent = { analytics: false, marketing: false };
const ALL: IConsent = { analytics: true, marketing: true };

/** Asks before the shop measures its ads (Decree 13/2023/ND-CP). Refusing takes as many presses as agreeing. */
export const ConsentBannerIsland = () => {
  const t = useTranslations('cookieConsent');
  const consent = useConsent();
  const isAskedAgain = useIsAsking();
  const banner = useRef<HTMLElement>(null);
  const [isChoosing, setIsChoosing] = useState(false);
  const [choice, setChoice] = useState(NONE);

  useEffect(() => {
    if (!isAskedAgain) return;
    setChoice(readConsent() ?? NONE);
    setIsChoosing(true);
    banner.current?.focus();
  }, [isAskedAgain]);

  if (consent === undefined || (consent !== null && !isAskedAgain)) return null;
  const save = (chosen: IConsent): void => {
    setIsChoosing(false);
    setIsAsking(false);
    saveConsent(chosen);
  };

  return (
    <section
      ref={banner}
      tabIndex={-1}
      data-consent
      aria-label={t('label')}
      className="fixed inset-x-0 bottom-0 z-45 border-t border-ivory-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-mu-md outline-none"
    >
      <div className="mu-wrap flex flex-col gap-3 py-4 md:flex-row md:items-center md:justify-between md:gap-8">
        <p className="text-sm leading-6 text-ink">{t('text')}</p>
        {isChoosing ? (
          <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2">
            {(['analytics', 'marketing'] as const).map((kind) => (
              <Checkbox
                key={kind}
                label={t(kind)}
                checked={choice[kind]}
                onCheckedChange={(isChecked) => {
                  setChoice({ ...choice, [kind]: isChecked === true });
                }}
              />
            ))}
            <Button
              type="button"
              onClick={() => {
                save(choice);
              }}
            >
              {t('save')}
            </Button>
          </div>
        ) : (
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                save(NONE);
              }}
            >
              {t('refuse')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setIsChoosing(true);
              }}
            >
              {t('choose')}
            </Button>
            <Button
              type="button"
              onClick={() => {
                save(ALL);
              }}
            >
              {t('acceptAll')}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
};
