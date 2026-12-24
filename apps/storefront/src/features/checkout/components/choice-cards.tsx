'use client';

import { cn } from '@mu/ui';
import { type ReactNode, useId } from 'react';

export interface IChoice<TValue extends string> {
  readonly value: TValue;
  readonly label: ReactNode;
  readonly hint?: ReactNode;
  readonly isDisabled?: boolean | undefined;
}

export interface IChoiceCardsProps<TValue extends string> {
  readonly legend: string;
  readonly isLegendHidden?: boolean | undefined;
  readonly choices: readonly IChoice<TValue>[];
  readonly value: TValue | undefined;
  readonly onChange: (value: TValue) => void;
  readonly className?: string | undefined;
}

/** One of a few choices, each on a card of its own. */
export const ChoiceCards = <TValue extends string>({
  legend,
  isLegendHidden = false,
  choices,
  value,
  onChange,
  className,
}: IChoiceCardsProps<TValue>) => {
  const name = useId();
  return (
    <fieldset>
      <legend className={isLegendHidden ? 'sr-only' : 'mb-2 text-sm font-medium text-ink'}>{legend}</legend>
      <div className={cn('grid gap-3', className)}>
        {choices.map((choice) => (
          <label
            key={choice.value}
            className={cn(
              'flex min-h-12 cursor-pointer items-start gap-3 rounded-control border bg-surface p-3.5 text-sm transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand',
              value === choice.value ? 'border-brand bg-brand-soft/40' : 'border-ivory-line hover:border-brand',
              choice.isDisabled && 'cursor-not-allowed bg-paper text-muted opacity-70 hover:border-ivory-line',
            )}
          >
            <input
              type="radio"
              name={name}
              value={choice.value}
              checked={value === choice.value}
              disabled={choice.isDisabled}
              onChange={() => {
                onChange(choice.value);
              }}
              className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
            />
            <span className="min-w-0 grow">
              <span className="block font-semibold wrap-anywhere text-ink">{choice.label}</span>
              {choice.hint ? (
                <span className="mt-1 block leading-6 wrap-anywhere text-muted">{choice.hint}</span>
              ) : null}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
};
