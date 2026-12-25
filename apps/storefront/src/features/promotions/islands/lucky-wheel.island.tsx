'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { isMotionReduced } from '@/lib/use-count-up';
import type { Spin } from '../promotions';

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

export interface ILuckyWheelIslandProps {
  readonly prizes: readonly string[];
  readonly isOpen: boolean;
  readonly isDone: boolean;
  readonly isBusy: boolean;
  /** The server draws the prize; `null` when it did not. */
  readonly onSpin: () => Promise<Spin | null>;
  /** The wheel stopped, so the prize can be told. */
  readonly onLanded: (spin: Spin) => void;
}

export const LuckyWheelIsland = ({ prizes, isOpen, isDone, isBusy, onSpin, onLanded }: ILuckyWheelIslandProps) => {
  const t = useTranslations('promotions');
  const isSpent = isDone || !isOpen;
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
    // Stops with the middle of the field below the pointer at the top.
    const target = FULL_CIRCLE - (result.index * slice + slice / 2);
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
        <p>{t('wheelText')}</p>
      </header>
      <div className="lucky-wheel">
        <div className="lucky-wheel-dial">
          <span className="lucky-wheel-pointer" aria-hidden="true" />
          <svg viewBox="0 0 200 200" style={{ transform: `rotate(${String(angle)}deg)` }} aria-hidden="true">
            {prizes.map((prize, index) => {
              const start = index * slice;
              const { fill, text } = FIELDS[index % FIELDS.length] ?? FIELDS[0];
              return (
                <g key={prize}>
                  <path
                    d={`M100 100 L${pointAt(start, 96)} A96 96 0 0 1 ${pointAt(start + slice, 96)} Z`}
                    fill={fill}
                    stroke="#dcdcd4"
                    strokeWidth="0.8"
                  />
                  <text
                    x="100"
                    y="34"
                    transform={`rotate(${String(start + slice / 2)} 100 100)`}
                    textAnchor="middle"
                    fill={text}
                  >
                    {prize}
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
          {isSpinning ? t('spinning') : t(isSpent ? 'spunToday' : 'spin')}
        </button>
      </div>
    </article>
  );
};
