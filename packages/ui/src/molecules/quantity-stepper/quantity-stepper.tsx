'use client';

import { type ChangeEvent, type JSX, type KeyboardEvent, useEffect, useState } from 'react';
import { Icon } from '../../atoms/icon';
import { IconButton } from '../../atoms/icon-button';
import { cn } from '../../lib/cn';

const DEFAULT_MIN = 1;
const DEFAULT_STEP = 1;
const DEFAULT_QUANTITY_LABEL = 'Số lượng';

const normalizeWholeInt = (value: number, fallback: number): number =>
  Number.isFinite(value) ? Math.trunc(value) : fallback;

const clampQuantity = (raw: number, min: number, max?: number): number => {
  const whole = Math.round(raw);
  const atLeastMin = Math.max(min, whole);
  return max !== undefined ? Math.min(max, atLeastMin) : atLeastMin;
};

export interface IQuantityStepperProps {
  readonly value: number;
  readonly onValueChange: (next: number) => void;
  readonly min?: number | undefined;
  readonly max?: number | undefined;
  readonly step?: number | undefined;
  readonly isDisabled?: boolean | undefined;
  readonly decreaseLabel: string;
  readonly increaseLabel: string;
  readonly quantityLabel?: string | undefined;
  readonly id?: string | undefined;
  readonly name?: string | undefined;
  readonly 'aria-describedby'?: string | undefined;
  readonly className?: string | undefined;
}

export const QuantityStepper = ({
  value,
  onValueChange,
  min = DEFAULT_MIN,
  max,
  step = DEFAULT_STEP,
  isDisabled = false,
  decreaseLabel,
  increaseLabel,
  quantityLabel = DEFAULT_QUANTITY_LABEL,
  id,
  name,
  'aria-describedby': ariaDescribedBy,
  className,
}: IQuantityStepperProps): JSX.Element => {
  const normalizedMin = normalizeWholeInt(min, DEFAULT_MIN);
  const normalizedMax =
    max !== undefined && Number.isFinite(max) ? Math.max(normalizedMin, Math.trunc(max)) : undefined;
  const normalizedStep = Math.max(1, normalizeWholeInt(step, DEFAULT_STEP));
  // A quantity outside the limits is shown as it is (a cart line may hold more than what is left); only changes are bound.
  const currentValue = normalizeWholeInt(value, normalizedMin);

  const [draftText, setDraftText] = useState(String(currentValue));
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => {
    if (!isEditing) {
      setDraftText(String(currentValue));
    }
  }, [currentValue, isEditing]);

  const canDecrement = !isDisabled && currentValue > normalizedMin;
  const canIncrement = !isDisabled && (normalizedMax === undefined || currentValue < normalizedMax);

  const emitValue = (nextRaw: number): void => {
    const clamped = clampQuantity(nextRaw, normalizedMin, normalizedMax);
    setDraftText(String(clamped));
    if (clamped !== currentValue) {
      onValueChange(clamped);
    }
  };

  const commitDraft = (): void => {
    setIsEditing(false);
    if (draftText.trim() === '') {
      setDraftText(String(currentValue));
      return;
    }
    const parsed = Number.parseInt(draftText, 10);
    if (!Number.isFinite(parsed)) {
      setDraftText(String(currentValue));
      return;
    }
    emitValue(parsed);
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const digits = event.target.value.replace(/\D+/g, '');
    setDraftText(digits);
    if (digits === '') {
      return;
    }
    const parsed = Number.parseInt(digits, 10);
    if (!Number.isFinite(parsed)) {
      return;
    }
    if (normalizedMax !== undefined && parsed > normalizedMax) {
      emitValue(normalizedMax);
      return;
    }
    if (parsed >= normalizedMin) {
      emitValue(parsed);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (isDisabled) {
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      emitValue(currentValue + normalizedStep);
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      emitValue(currentValue - normalizedStep);
      return;
    }
    if (event.key === 'Home') {
      event.preventDefault();
      emitValue(normalizedMin);
      return;
    }
    if (event.key === 'End' && normalizedMax !== undefined) {
      event.preventDefault();
      emitValue(normalizedMax);
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      commitDraft();
    }
  };

  return (
    <div
      className={cn(
        'inline-flex items-center overflow-hidden rounded-control border border-stroke bg-surface dark:border-form-strokedark dark:bg-form-input',
        isDisabled && 'opacity-60',
        className,
      )}
    >
      <IconButton
        aria-label={decreaseLabel}
        variant="ghost"
        size="md"
        disabled={!canDecrement}
        onClick={() => {
          emitValue(currentValue - normalizedStep);
        }}
        className="rounded-none border-r border-stroke text-ink dark:border-form-strokedark dark:text-white"
      >
        <Icon name="minus" size={16} />
      </IconButton>
      <input
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        role="spinbutton"
        aria-label={quantityLabel}
        aria-describedby={ariaDescribedBy}
        aria-valuemin={normalizedMin}
        aria-valuemax={normalizedMax}
        aria-valuenow={currentValue}
        disabled={isDisabled}
        value={isEditing ? draftText : String(currentValue)}
        onFocus={() => {
          setIsEditing(true);
          setDraftText(String(currentValue));
        }}
        onBlur={commitDraft}
        onChange={handleInputChange}
        onKeyDown={handleKeyDown}
        className="min-h-11 w-12 bg-transparent px-1 text-center text-sm font-semibold text-ink tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-inset disabled:cursor-not-allowed dark:text-white"
      />
      <IconButton
        aria-label={increaseLabel}
        variant="ghost"
        size="md"
        disabled={!canIncrement}
        onClick={() => {
          emitValue(currentValue + normalizedStep);
        }}
        className="rounded-none border-l border-stroke text-ink dark:border-form-strokedark dark:text-white"
      >
        <Icon name="plus" size={16} />
      </IconButton>
    </div>
  );
};
