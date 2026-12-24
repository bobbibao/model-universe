'use client';

import { Button, cn, Icon } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { SectionCard } from '@/features/checkout/components/section-card';
import { CHECK_IN_DAYS, daysDone, type MyPromotions } from '../promotions';

const DAYS = Array.from({ length: CHECK_IN_DAYS }, (_, index) => index + 1);

export interface ICheckInCardIslandProps {
  /** `undefined` for a guest. */
  readonly checkIn: MyPromotions['checkIn'] | undefined;
  readonly isOpen: boolean;
  readonly isBusy: boolean;
  readonly onCheckIn: () => void;
}

export const CheckInCardIsland = ({ checkIn, isOpen, isBusy, onCheckIn }: ICheckInCardIslandProps) => {
  const t = useTranslations('promotions');
  const done = checkIn ? daysDone(checkIn) : 0;
  const isDoneToday = checkIn?.doneToday ?? false;

  const label = (): string => {
    if (!isOpen) return t('comingSoon');
    if (isDoneToday) return t('checkedIn');
    return checkIn ? t('checkinNow', { points: checkIn.nextReward.points }) : t('checkinTitle');
  };

  return (
    <SectionCard title={t('checkinTitle')}>
      <p className="text-sm leading-6 text-muted">{t('checkinText')}</p>
      <p className="mt-4 text-sm font-medium text-ink">{t('streakLabel', { streak: done, total: CHECK_IN_DAYS })}</p>
      <ol className="mt-2 grid grid-cols-7 gap-1.5">
        {DAYS.map((day) => {
          const isDone = day <= done;
          const isNext = !isDoneToday && day === done + 1;
          return (
            <li
              key={day}
              className={cn(
                'flex min-h-16 flex-col items-center justify-center gap-1 rounded-control border text-xs',
                isDone && 'border-brand bg-brand-soft/70 text-brand',
                !isDone && (isNext ? 'border-navy-950 text-ink' : 'border-ivory-line text-muted'),
              )}
            >
              <span className="grid h-5 place-items-center font-semibold">
                {isDone ? (
                  <Icon name="check" size={16} />
                ) : day === CHECK_IN_DAYS ? (
                  <Icon name="gift" size={16} />
                ) : (
                  day
                )}
              </span>
              <span className="sr-only">{isDone ? t('dayDone', { day }) : t('day', { day })}</span>
            </li>
          );
        })}
      </ol>
      <Button
        type="button"
        className="mt-5"
        isFullWidth
        disabled={!isOpen || isDoneToday || isBusy}
        onClick={onCheckIn}
      >
        {label()}
      </Button>
    </SectionCard>
  );
};
