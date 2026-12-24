'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

interface ICountdownIslandProps {
  readonly label: string;
  readonly until: string;
  /** When the server drew the page, so that the first picture in the browser is the same. */
  readonly renderedAt: string;
}

const MINUTE_MS = 60_000;

export const CountdownIsland = ({ label, until, renderedAt }: ICountdownIslandProps) => {
  const t = useTranslations('sales');
  const [now, setNow] = useState(() => Date.parse(renderedAt));
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, MINUTE_MS / 2);
    return () => {
      clearInterval(timer);
    };
  }, []);

  const minutes = Math.max(0, Math.floor((Date.parse(until) - now) / MINUTE_MS));
  return (
    <p className="flex flex-wrap items-baseline gap-2 text-sm text-navy-300">
      <span>{label}</span>
      <time dateTime={until} className="text-lg font-semibold text-white">
        {t('remaining', {
          days: Math.floor(minutes / 1440),
          hours: Math.floor((minutes % 1440) / 60),
          minutes: minutes % 60,
        })}
      </time>
    </p>
  );
};
