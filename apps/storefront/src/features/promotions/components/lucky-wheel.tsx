import { WHEEL_SPIN_COST_POINTS } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { isMotionReduced } from '@/hooks/use-count-up';
import type { Promotions, Spin } from '../utils/promotions';

const TURNS = 5;
const TURN_MS = 4200;
const FULL_CIRCLE = 360;
const FIELDS = [
  { fill: '#102a43', text: '#ffffff' },
  { fill: '#f0f0ea', text: '#102a43' },
  { fill: '#e2f1ea', text: '#066a4c' },
  { fill: '#ffffff', text: '#102a43' },
] as const;

const pointAt = (degrees: number, radius: number): string => {
  const angle = ((degrees - 90) * Math.PI) / 180;
  // Rounded, because the server and the browser may differ in the last digit.
  return `${(100 + radius * Math.cos(angle)).toFixed(2)} ${(100 + radius * Math.sin(angle)).toFixed(2)}`;
};

/** A single prize fills the circle, which one arc cannot draw. */
const fieldOf = (start: number, slice: number): string =>
  slice >= FULL_CIRCLE
    ? 'M100 4 A96 96 0 1 1 100 196 A96 96 0 1 1 100 4 Z'
    : `M100 100 L${pointAt(start, 96)} A96 96 0 ${slice > FULL_CIRCLE / 2 ? '1' : '0'} 1 ${pointAt(start + slice, 96)} Z`;

export interface ILuckyWheelProps {
  readonly prizes: Promotions['wheelPrizes'];
  readonly isOpen: boolean;
  readonly isDone: boolean;
  readonly available: number | undefined;
  readonly isBusy: boolean;
  /** The server draws the prize; `null` when it did not. */
  readonly onSpin: () => Promise<Spin | null>;
  /** The wheel stopped, so the prize can be told. */
  readonly onLanded: (spin: Spin) => void;
}

export const LuckyWheel = ({ prizes, isOpen, isDone, available, isBusy, onSpin, onLanded }: ILuckyWheelProps) => {
  const t = useTranslations('promotions');
  const isClosed = !isOpen || prizes.length === 0;
  const hasTooFewPoints = available !== undefined && available < WHEEL_SPIN_COST_POINTS;
  const isSpent = isDone || isClosed || hasTooFewPoints;
  const [angle, setAngle] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const slice = FULL_CIRCLE / Math.max(1, prizes.length);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  const spin = async (): Promise<void> => {
    setIsSpinning(true);
    const result = await onSpin();
    if (!result) {
      setIsSpinning(false);
      return;
    }
    const index = prizes.findIndex(({ id }) => id === result.prizeId);
    if (index < 0) {
      // The shop changed the wheel after this page was loaded, so there is no field to stop on.
      setIsSpinning(false);
      onLanded(result);
      return;
    }
    // Stops with the middle of the field below the pointer at the top.
    const target = FULL_CIRCLE - (index * slice + slice / 2);
    setAngle((current) => current - (current % FULL_CIRCLE) + TURNS * FULL_CIRCLE + target);
    timer.current = setTimeout(
      () => {
        setIsSpinning(false);
        onLanded(result);
      },
      isMotionReduced() ? 0 : TURN_MS,
    );
  };

  return (
    <article className="promo-card promo-wheel">
      <header>
        <h2>{t('wheelTitle')}</h2>
        <p>{t('wheelText', { cost: WHEEL_SPIN_COST_POINTS })}</p>
      </header>
      <div className="lucky-wheel">
        <div className="lucky-wheel-dial">
          <span className="lucky-wheel-pointer" aria-hidden="true" />
          <svg viewBox="0 0 200 200" style={{ transform: `rotate(${String(angle)}deg)` }} aria-hidden="true">
            {prizes.map(({ id, label }, index) => {
              const start = index * slice;
              const { fill, text } = FIELDS[index % FIELDS.length] ?? FIELDS[0];
              return (
                <g key={id}>
                  <path d={fieldOf(start, slice)} fill={fill} stroke="#dcdcd4" strokeWidth="0.8" />
                  <text
                    x="100"
                    y="34"
                    transform={`rotate(${String(start + slice / 2)} 100 100)`}
                    textAnchor="middle"
                    fill={text}
                  >
                    {label}
                  </text>
                </g>
              );
            })}
            <circle cx="100" cy="100" r="98" fill="none" stroke="#102a43" strokeWidth="3" />
            <circle cx="100" cy="100" r="15" fill="#102a43" stroke="#ffffff" strokeWidth="3" />
          </svg>
        </div>
        <button
          type="button"
          className="lucky-wheel-button"
          disabled={isSpent || isBusy || isSpinning}
          onClick={() => void spin()}
        >
          {isSpinning
            ? t('spinning')
            : t(isClosed ? 'wheelClosed' : isDone ? 'spunToday' : hasTooFewPoints ? 'wheelLow' : 'spin')}
        </button>
      </div>
    </article>
  );
};
