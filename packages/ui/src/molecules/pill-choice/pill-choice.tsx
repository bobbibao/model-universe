'use client';

import { useState } from 'react';
import { useSlidingMark } from '../../hooks/use-sliding-mark';
import { cn } from '../../lib/cn';

export interface IPillOption<TValue extends string> {
  readonly value: TValue;
  readonly label: string;
  /** A word more, for who rests the pointer on it. */
  readonly hint?: string | undefined;
  readonly isPressed: boolean;
}

export interface IPillChoiceProps<TValue extends string> {
  /** The name of the group, for screen readers. */
  readonly label: string;
  /** More than one can be pressed when they mean the same: today is also this month on the first day of it. */
  readonly options: readonly IPillOption<TValue>[];
  /** With the button itself, for what starts from it. */
  readonly onPick: (value: TValue, button: HTMLButtonElement) => void;
  /** With a ground around the choices, for a few of them in a card. */
  readonly isFramed?: boolean | undefined;
  readonly className?: string | undefined;
}

/** A few choices in one row, all in sight, with one dark ground that slides to the pressed one. */
export const PillChoice = <TValue extends string>({
  label,
  options,
  onPick,
  isFramed = false,
  className,
}: IPillChoiceProps<TValue>) => {
  const [picked, setPicked] = useState<TValue>();
  const pressed = options.filter(({ isPressed }) => isPressed);
  const marked = (pressed.find(({ value }) => value === picked) ?? pressed[0])?.value;
  const { area, mark } = useSlidingMark<HTMLDivElement>(marked ?? '');
  return (
    <div
      ref={area}
      role="group"
      aria-label={label}
      className={cn(
        'relative flex flex-wrap gap-1',
        isFramed && 'w-fit rounded-[1.625rem] bg-mist-deep/60 p-1',
        className,
      )}
    >
      <span ref={mark} aria-hidden="true" className="absolute rounded-full bg-lead opacity-0" />
      {options.map(({ value, label: text, hint, isPressed }) => (
        <button
          key={value}
          type="button"
          aria-pressed={isPressed}
          title={hint}
          data-marked={value === marked}
          className={cn(
            'relative inline-flex cursor-pointer items-center rounded-full px-3.5 text-sm font-medium transition-[color,background-color,scale] duration-250 ease-mu focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mist-ink active:scale-95',
            // Short inside a frame; the finger still gets its 44px.
            isFramed ? 'min-h-9 after:absolute after:inset-x-0 after:-inset-y-1' : 'min-h-11',
            value === marked ? 'text-mist' : 'text-mist-ink',
            value !== marked && (isPressed ? 'bg-mist-deep' : 'hover:bg-mist-card'),
          )}
          onClick={({ currentTarget }) => {
            setPicked(value);
            onPick(value, currentTarget);
          }}
        >
          {text}
        </button>
      ))}
    </div>
  );
};
