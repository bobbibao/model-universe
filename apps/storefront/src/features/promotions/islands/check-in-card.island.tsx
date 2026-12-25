'use client';

import { useTranslations } from 'next-intl';
import { PromoIcon } from '@/components/promo-icon';
import { CHECK_IN_DAYS, CHECK_IN_POINTS, daysDone, type MyPromotions } from '../promotions';

export interface ICheckInCardIslandProps {
  /** `undefined` for a guest. */
  readonly checkIn: MyPromotions['checkIn'] | undefined;
  readonly isOpen: boolean;
  readonly isBusy: boolean;
  readonly onCheckIn: () => void;
}

const markOf = (day: number, points: number, isDone: boolean) => {
  if (isDone) return <PromoIcon name="check" size={16} />;
  return day === CHECK_IN_DAYS ? <PromoIcon name="gift" size={16} /> : `+${String(points)}`;
};

export const CheckInCardIsland = ({ checkIn, isOpen, isBusy, onCheckIn }: ICheckInCardIslandProps) => {
  const t = useTranslations('promotions');
  const done = checkIn ? daysDone(checkIn) : 0;
  const isDoneToday = checkIn?.doneToday ?? false;

  const label = (): string => {
    if (!isOpen) return t('comingSoon');
    if (isDoneToday) return t('checkedIn');
    return t('checkinNow', { points: checkIn?.nextReward.points ?? CHECK_IN_POINTS[0] });
  };

  return (
    <article className="promo-card promo-checkin">
      <header>
        <h2>{t('checkinTitle')}</h2>
        <p>{t('checkinText')}</p>
      </header>
      <div className="checkin-streak">
        <span>{t('streakLabel', { streak: done, total: CHECK_IN_DAYS })}</span>
        <i>
          <em style={{ width: `${String((done / CHECK_IN_DAYS) * 100)}%` }} />
        </i>
      </div>
      <ol className="checkin-days">
        {CHECK_IN_POINTS.map((points, index) => {
          const day = index + 1;
          const isDone = day <= done;
          const isNext = !isDoneToday && day === done + 1;
          return (
            <li
              key={day}
              className={`${isDone ? 'is-done' : ''}${isNext ? ' is-today' : ''}${day === CHECK_IN_DAYS ? ' is-gift' : ''}`}
            >
              <span className="checkin-mark">{markOf(day, points, isDone)}</span>
              <small>{t('day', { day })}</small>
            </li>
          );
        })}
      </ol>
      <button type="button" className="promo-button" disabled={isBusy || isDoneToday || !isOpen} onClick={onCheckIn}>
        {label()}
      </button>
    </article>
  );
};
