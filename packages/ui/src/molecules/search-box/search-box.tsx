'use client';

import { type ChangeEvent, type JSX, type KeyboardEvent, type Ref, useEffect, useRef, useState } from 'react';
import { Icon } from '../../atoms/icon';
import { IconButton } from '../../atoms/icon-button';
import { Input, type IInputProps } from '../../atoms/input';
import { Spinner } from '../../atoms/spinner';
import { useDebouncedValue } from '../../hooks/use-debounced-value';
import { cn } from '../../lib/cn';

const DEFAULT_DEBOUNCE_MS = 300;
const DEFAULT_CLEAR_LABEL = 'Xóa tìm kiếm';

const assignRef = <TNode,>(ref: Ref<TNode> | undefined, node: TNode | null): void => {
  if (typeof ref === 'function') {
    ref(node);
    return;
  }
  if (ref !== undefined && ref !== null) {
    ref.current = node;
  }
};

export interface ISearchBoxProps extends Omit<
  IInputProps,
  'type' | 'leadingAddon' | 'trailingAddon' | 'value' | 'defaultValue'
> {
  readonly value?: string | undefined;
  readonly defaultValue?: string | undefined;
  readonly onValueChange?: ((query: string) => void) | undefined;
  readonly onDebouncedChange?: ((query: string) => void) | undefined;
  readonly debounceMs?: number | undefined;
  readonly onSearchSubmit?: ((query: string) => void) | undefined;
  readonly onClear?: (() => void) | undefined;
  readonly clearLabel?: string | undefined;
  readonly isLoading?: boolean | undefined;
  readonly hasLeadingIcon?: boolean | undefined;
  readonly inputClassName?: string | undefined;
}

export const SearchBox = ({
  value,
  defaultValue = '',
  onValueChange,
  onDebouncedChange,
  debounceMs = DEFAULT_DEBOUNCE_MS,
  onSearchSubmit,
  onClear,
  clearLabel = DEFAULT_CLEAR_LABEL,
  isLoading = false,
  hasLeadingIcon = true,
  disabled: isDisabled = false,
  className,
  inputClassName,
  onChange,
  onKeyDown,
  ref,
  ...restProps
}: ISearchBoxProps): JSX.Element => {
  const isControlled = value !== undefined;
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const currentValue = isControlled ? value : uncontrolledValue;
  const hasValue = currentValue.length > 0;
  const inputRef = useRef<HTMLInputElement>(null);

  const debouncedValue = useDebouncedValue(currentValue, debounceMs);
  const previousDebouncedRef = useRef(debouncedValue);
  const onDebouncedChangeRef = useRef(onDebouncedChange);
  onDebouncedChangeRef.current = onDebouncedChange;

  useEffect(() => {
    if (previousDebouncedRef.current === debouncedValue) {
      return;
    }
    previousDebouncedRef.current = debouncedValue;
    onDebouncedChangeRef.current?.(debouncedValue);
  }, [debouncedValue]);

  const handleChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const nextValue = event.target.value;
    if (!isControlled) {
      setUncontrolledValue(nextValue);
    }
    onValueChange?.(nextValue);
    onChange?.(event);
  };

  const handleClear = (): void => {
    if (!isControlled) {
      setUncontrolledValue('');
    }
    onValueChange?.('');
    onClear?.();
    inputRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    onKeyDown?.(event);
    if (!event.defaultPrevented && event.key === 'Enter' && onSearchSubmit !== undefined) {
      event.preventDefault();
      onSearchSubmit(currentValue);
    }
  };

  const rightPaddingClass = isLoading && hasValue ? 'pr-18' : hasValue || isLoading ? 'pr-12' : '';

  return (
    <div className={cn('relative flex w-full items-center', className)}>
      <Input
        ref={(node) => {
          inputRef.current = node;
          assignRef(ref, node);
        }}
        type="search"
        value={currentValue}
        disabled={isDisabled}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        leadingAddon={hasLeadingIcon ? <Icon name="search" size={16} /> : undefined}
        className={cn(rightPaddingClass, inputClassName)}
        {...restProps}
      />
      {isLoading || hasValue ? (
        <div className="absolute inset-y-0 right-0 flex items-center">
          {isLoading ? (
            <span className={cn('inline-flex items-center justify-center', hasValue ? 'pr-1' : 'pr-3')}>
              <Spinner size="sm" tone="muted" isDecorative />
            </span>
          ) : null}
          {hasValue ? (
            <IconButton
              aria-label={clearLabel}
              variant="ghost"
              size="md"
              disabled={isDisabled}
              onClick={handleClear}
              className="text-muted hover:text-ink dark:text-bodydark dark:hover:text-white"
            >
              <Icon name="close" size={16} />
            </IconButton>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
