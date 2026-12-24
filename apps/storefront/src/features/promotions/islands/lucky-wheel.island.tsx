'use client';

import { Button, usePrefersReducedMotion } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { SectionCard } from '@/features/checkout/components/section-card';
import type { Spin } from '../promotions';

const TURNS = 5;
const TURN_MS = 4200;
const FULL_CIRCLE = 360;
const FIELDS = [
  { fill: 'fill-navy-950', text: 'fill-white' },
  { fill: 'fill-paper', text: 'fill-navy-950' },
  { fill: 'fill-brand-soft', text: 'fill-brand-deep' },
  { fill: 'fill-surface', text: 'fill-navy-950' },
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
  const isStill = usePrefersReducedMotion();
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
      isStill ? 0 : TURN_MS,
    );
  };

  const label = (): string => {
    if (!isOpen) return t('comingSoon');
    if (isSpinning) return t('spinning');
    return t(isDone ? 'spunToday' : 'spin');
  };

  return (
    <SectionCard title={t('wheelTitle')}>
      <p className="text-sm leading-6 text-muted">{t('wheelText')}</p>
      <div className="relative mx-auto mt-5 max-w-72">
        <span
          aria-hidden="true"
          className="absolute -top-1 left-1/2 z-10 -translate-x-1/2 border-x-10 border-t-16 border-x-transparent border-t-sale"
        />
        {/* The corners of a turned square would make the page wider. */}
        <div className="overflow-hidden rounded-full">
          <svg
            viewBox="0 0 200 200"
            aria-hidden="true"
            style={{
              transform: `rotate(${String(angle)}deg)`,
              transitionDuration: isStill ? '0ms' : `${String(TURN_MS)}ms`,
            }}
            className="w-full transition-transform ease-out"
          >
            {prizes.map((prize, index) => {
              const start = index * slice;
              const look = FIELDS[index % FIELDS.length] ?? FIELDS[0];
              return (
                <g key={prize}>
                  <path
                    d={`M100 100 L${pointAt(start, 96)} A96 96 0 0 1 ${pointAt(start + slice, 96)} Z`}
                    className={`${look.fill} stroke-ivory-line`}
                  />
                  <text
                    x="100"
                    y="32"
                    textAnchor="middle"
                    transform={`rotate(${(start + slice / 2).toFixed(2)} 100 100)`}
                    className={`${look.text} text-[9px] font-semibold`}
                  >
                    {prize}
                  </text>
                </g>
              );
            })}
            <circle cx="100" cy="100" r="97" className="fill-none stroke-navy-950 stroke-3" />
            <circle cx="100" cy="100" r="14" className="fill-navy-950 stroke-white stroke-3" />
          </svg>
        </div>
      </div>
      <ul className="sr-only">
        {prizes.map((prize) => (
          <li key={prize}>{prize}</li>
        ))}
      </ul>
      <Button
        type="button"
        className="mt-5"
        isFullWidth
        disabled={!isOpen || isDone || isBusy || isSpinning}
        onClick={() => void spin()}
      >
        {label()}
      </Button>
    </SectionCard>
  );
};
