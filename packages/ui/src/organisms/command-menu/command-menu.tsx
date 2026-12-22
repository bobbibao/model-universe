'use client';

import { Dialog as DialogPrimitive } from 'radix-ui';
import {
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Divider } from '../../atoms/divider';
import { Icon, type IconName } from '../../atoms/icon';
import { IconButton } from '../../atoms/icon-button';
import { cn } from '../../lib/cn';

const COMBINING_DIACRITICS_PATTERN = /[\u0300-\u036f]/g;
const VIETNAMESE_D_PATTERN = /đ/g;

export interface ICommandMenuItem {
  readonly key: string;
  readonly label: string;
  readonly group: string;
  readonly href?: string | undefined;
  readonly description?: string | undefined;
  readonly keywords?: readonly string[] | undefined;
  readonly iconName?: IconName | undefined;
  readonly shortcut?: string | undefined;
  readonly onSelect?: (() => void) | undefined;
}

export interface ICommandMenuLabels {
  readonly triggerLabel?: string | undefined;
  readonly dialogTitle?: string | undefined;
  readonly dialogDescription?: string | undefined;
  readonly searchPlaceholder?: string | undefined;
  readonly searchInputLabel?: string | undefined;
  readonly closeLabel?: string | undefined;
  readonly emptyMessage?: string | undefined;
  readonly shortcutLabel?: string | undefined;
  readonly formatResultCount?: ((count: number) => string) | undefined;
}

export interface ICommandMenuProps {
  readonly items: readonly ICommandMenuItem[];
  readonly isOpen?: boolean | undefined;
  readonly defaultIsOpen?: boolean | undefined;
  readonly onOpenChange?: ((isOpen: boolean) => void) | undefined;
  readonly onSelectItem?: ((item: ICommandMenuItem) => void) | undefined;
  readonly shouldShowTrigger?: boolean | undefined;
  readonly shouldEnableShortcut?: boolean | undefined;
  readonly labels?: ICommandMenuLabels | undefined;
  readonly triggerLabel?: string | undefined;
  readonly shortcutLabel?: string | undefined;
  readonly triggerClassName?: string | undefined;
  readonly className?: string | undefined;
}

interface ICommandMenuGroup {
  readonly title: string;
  readonly entries: readonly {
    readonly item: ICommandMenuItem;
    readonly flatIndex: number;
  }[];
}

export const normalizeSearchText = (value: string): string =>
  value
    .toLocaleLowerCase()
    .normalize('NFD')
    .replace(VIETNAMESE_D_PATTERN, 'd')
    .replace(COMBINING_DIACRITICS_PATTERN, '')
    .trim();

export const filterCommandItems = (items: readonly ICommandMenuItem[], query: string): readonly ICommandMenuItem[] => {
  const normalizedQuery = normalizeSearchText(query);
  if (normalizedQuery.length === 0) {
    return items;
  }

  return items.filter((item) => {
    const searchableText = [
      item.label,
      item.group,
      item.href ?? '',
      item.description ?? '',
      ...(item.keywords ?? []),
    ].join(' ');
    return normalizeSearchText(searchableText).includes(normalizedQuery);
  });
};

const isModalDialogVisible = (dialog: Element): boolean => {
  if (dialog.hasAttribute('hidden') || dialog.getAttribute('aria-hidden') === 'true') {
    return false;
  }
  if (dialog.getClientRects().length > 0) {
    return true;
  }
  if (typeof window === 'undefined') {
    return false;
  }
  const computed = window.getComputedStyle(dialog);
  return computed.display !== 'none' && computed.visibility !== 'hidden';
};

const hasAnotherBlockingModalOpen = (): boolean => {
  if (document.querySelector('.admin-workspace-body[inert]') !== null) {
    return true;
  }
  return Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"]')).some(isModalDialogVisible);
};

export const CommandMenu = ({
  items,
  isOpen,
  defaultIsOpen = false,
  onOpenChange,
  onSelectItem,
  shouldShowTrigger = true,
  shouldEnableShortcut = true,
  labels,
  triggerLabel,
  shortcutLabel,
  triggerClassName,
  className,
}: ICommandMenuProps): JSX.Element => {
  const isControlled = isOpen !== undefined;
  const [isUncontrolledOpen, setIsUncontrolledOpen] = useState(defaultIsOpen);
  const isMenuOpen = isControlled ? isOpen : isUncontrolledOpen;

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();
  const optionPrefix = useId();

  const resolvedTriggerLabel = triggerLabel ?? labels?.triggerLabel ?? 'Search pages';
  const resolvedShortcutLabel = shortcutLabel ?? labels?.shortcutLabel ?? '⌘ / Ctrl K';
  const resolvedDialogTitle = labels?.dialogTitle ?? resolvedTriggerLabel;
  const resolvedDialogDescription =
    labels?.dialogDescription ?? 'Type to filter destinations and press Enter to navigate.';
  const resolvedPlaceholder = labels?.searchPlaceholder ?? 'Jump to a page or action...';
  const resolvedInputLabel = labels?.searchInputLabel ?? resolvedDialogTitle;
  const resolvedCloseLabel = labels?.closeLabel ?? 'Close command menu';
  const resolvedEmptyMessage = labels?.emptyMessage ?? 'No matching pages found.';

  const setOpenState = useCallback(
    (isNextOpen: boolean): void => {
      if (isNextOpen) {
        setQuery('');
        setActiveIndex(0);
      }
      if (!isControlled) {
        setIsUncontrolledOpen(isNextOpen);
      }
      onOpenChange?.(isNextOpen);
    },
    [isControlled, onOpenChange],
  );

  useEffect(() => {
    if (isMenuOpen) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [isMenuOpen]);

  useEffect(() => {
    if (!shouldEnableShortcut) {
      return;
    }

    const handleShortcut = (event: KeyboardEvent): void => {
      const isModifierPressed = event.ctrlKey || event.metaKey;
      if (!isModifierPressed || event.key.toLowerCase() !== 'k') {
        return;
      }

      if (!isMenuOpen && hasAnotherBlockingModalOpen()) {
        return;
      }

      event.preventDefault();
      setOpenState(!isMenuOpen);
    };

    document.addEventListener('keydown', handleShortcut);
    return () => {
      document.removeEventListener('keydown', handleShortcut);
    };
  }, [isMenuOpen, setOpenState, shouldEnableShortcut]);

  const filteredItems = useMemo(() => filterCommandItems(items, query), [items, query]);

  const { groups, flatItems } = useMemo(() => {
    const groupMap = new Map<string, ICommandMenuItem[]>();
    for (const item of filteredItems) {
      const existing = groupMap.get(item.group);
      if (existing !== undefined) {
        existing.push(item);
      } else {
        groupMap.set(item.group, [item]);
      }
    }

    const orderedFlat: ICommandMenuItem[] = [];
    const groupedSections: ICommandMenuGroup[] = [];

    for (const [title, groupItems] of groupMap.entries()) {
      const entries = groupItems.map((item) => {
        const flatIndex = orderedFlat.length;
        orderedFlat.push(item);
        return { item, flatIndex };
      });
      groupedSections.push({ title, entries });
    }

    return { groups: groupedSections, flatItems: orderedFlat };
  }, [filteredItems]);

  const clampedActiveIndex = flatItems.length === 0 ? -1 : Math.min(activeIndex, flatItems.length - 1);
  const activeOptionId = clampedActiveIndex >= 0 ? `${optionPrefix}-option-${clampedActiveIndex}` : undefined;

  const handleSelect = (item: ICommandMenuItem): void => {
    item.onSelect?.();
    onSelectItem?.(item);
    setOpenState(false);
  };

  const handleInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>): void => {
    if (flatItems.length === 0) {
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatItems.length);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
      return;
    }

    if (event.key === 'Home') {
      event.preventDefault();
      setActiveIndex(0);
      return;
    }

    if (event.key === 'End') {
      event.preventDefault();
      setActiveIndex(flatItems.length - 1);
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      const selectedItem = clampedActiveIndex >= 0 ? flatItems[clampedActiveIndex] : undefined;
      if (selectedItem !== undefined) {
        handleSelect(selectedItem);
      }
    }
  };

  const resultCountText =
    labels?.formatResultCount !== undefined
      ? labels.formatResultCount(flatItems.length)
      : `${flatItems.length} results`;

  return (
    <DialogPrimitive.Root open={isMenuOpen} onOpenChange={setOpenState}>
      {shouldShowTrigger ? (
        <DialogPrimitive.Trigger asChild>
          <button
            type="button"
            aria-label={resolvedTriggerLabel}
            className={cn(
              'inline-flex min-h-11 items-center gap-2.5 rounded-full border border-line-strong bg-surface px-3.5 text-sm font-medium text-ink-muted transition-colors duration-150 ease-mu hover:border-brand-deep hover:bg-fill/40 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:border-form-strokedark dark:bg-boxdark dark:text-bodydark1 dark:hover:border-brand-glow dark:hover:text-white',
              triggerClassName,
            )}
          >
            <Icon name="search" size={17} className="shrink-0" />
            <span className="truncate">{resolvedTriggerLabel}</span>
            <kbd className="ml-2 hidden shrink-0 rounded border border-line-strong bg-fill/60 px-1.5 py-0.5 font-sans text-[11px] font-medium text-muted sm:inline-block dark:border-form-strokedark dark:bg-navy-900 dark:text-bodydark">
              {resolvedShortcutLabel}
            </kbd>
          </button>
        </DialogPrimitive.Trigger>
      ) : null}

      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-navy-950/70 backdrop-blur-xs" />
        <DialogPrimitive.Content
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            inputRef.current?.focus();
          }}
          className={cn(
            'fixed top-[10vh] left-1/2 z-50 flex max-h-[80dvh] w-[min(92vw,580px)] -translate-x-1/2 flex-col overflow-hidden rounded-panel border border-line bg-surface text-ink shadow-mu-md outline-none dark:border-strokedark dark:bg-boxdark dark:text-white',
            className,
          )}
        >
          <div className="flex items-center justify-between gap-3 px-5 py-3.5">
            <DialogPrimitive.Title className="text-base font-semibold text-ink dark:text-white">
              {resolvedDialogTitle}
            </DialogPrimitive.Title>
            <DialogPrimitive.Close asChild>
              <IconButton
                variant="ghost"
                shape="circle"
                aria-label={resolvedCloseLabel}
                className="text-muted hover:text-ink dark:text-bodydark dark:hover:text-white"
              >
                <Icon name="close" size={18} />
              </IconButton>
            </DialogPrimitive.Close>
          </div>

          <DialogPrimitive.Description className="sr-only">{resolvedDialogDescription}</DialogPrimitive.Description>

          <Divider />

          <div className="px-4 pt-4 pb-2">
            <div className="relative flex items-center">
              <Icon
                name="search"
                size={18}
                className="pointer-events-none absolute left-3.5 text-muted dark:text-bodydark"
              />
              <input
                ref={inputRef}
                type="search"
                role="combobox"
                aria-expanded="true"
                aria-controls={listboxId}
                aria-activedescendant={activeOptionId}
                aria-autocomplete="list"
                aria-label={resolvedInputLabel}
                placeholder={resolvedPlaceholder}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handleInputKeyDown}
                className="min-h-11 w-full rounded-control border border-line-strong bg-surface py-2.5 pr-4 pl-10 text-sm text-ink placeholder:text-muted focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:border-form-strokedark dark:bg-navy-950 dark:text-white dark:placeholder:text-bodydark2"
              />
            </div>

            <p role="status" className="mt-2.5 px-1 text-xs font-medium text-muted dark:text-bodydark">
              {resultCountText}
            </p>
          </div>

          <div
            id={listboxId}
            role="listbox"
            aria-label={resolvedDialogTitle}
            className="flex-1 overflow-y-auto px-3 pb-4"
          >
            {groups.length > 0 ? (
              <div className="flex flex-col gap-3">
                {groups.map((group) => (
                  <div key={group.title} role="group" aria-label={group.title} className="flex flex-col gap-1">
                    <div className="px-2.5 pt-1 text-[11px] font-semibold tracking-wider text-muted uppercase dark:text-bodydark2">
                      {group.title}
                    </div>
                    {group.entries.map(({ item, flatIndex }) => {
                      const isSelected = flatIndex === clampedActiveIndex;
                      const optionId = `${optionPrefix}-option-${flatIndex}`;

                      return (
                        <button
                          key={item.key}
                          id={optionId}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onMouseEnter={() => {
                            setActiveIndex(flatIndex);
                          }}
                          onClick={() => {
                            handleSelect(item);
                          }}
                          className={cn(
                            'flex min-h-11 w-full items-center justify-between gap-3 rounded-control px-3 py-2 text-left transition-colors duration-150 ease-mu focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                            isSelected
                              ? 'bg-navy-950 text-cream dark:bg-navy-800 dark:text-white'
                              : 'text-ink hover:bg-fill/70 dark:text-bodydark1 dark:hover:bg-navy-900',
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            {item.iconName !== undefined ? (
                              <Icon
                                name={item.iconName}
                                size={17}
                                className={cn('shrink-0', isSelected ? 'text-gold' : 'text-muted dark:text-bodydark')}
                              />
                            ) : null}
                            <span className="flex min-w-0 flex-col">
                              <span className="truncate text-sm font-semibold">{item.label}</span>
                              {item.description !== undefined ? (
                                <span
                                  className={cn(
                                    'truncate text-xs',
                                    isSelected ? 'text-navy-300' : 'text-muted dark:text-bodydark2',
                                  )}
                                >
                                  {item.description}
                                </span>
                              ) : null}
                            </span>
                          </span>

                          <span className="flex shrink-0 items-center gap-2">
                            {item.shortcut !== undefined ? (
                              <kbd
                                className={cn(
                                  'rounded border px-1.5 py-0.5 font-sans text-[11px]',
                                  isSelected
                                    ? 'border-white/25 text-cream'
                                    : 'border-line-strong text-muted dark:border-form-strokedark dark:text-bodydark',
                                )}
                              >
                                {item.shortcut}
                              </kbd>
                            ) : null}
                            <Icon
                              name="arrow"
                              size={16}
                              className={cn('shrink-0', isSelected ? 'text-gold' : 'text-muted dark:text-bodydark')}
                            />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            ) : (
              <p className="px-4 py-10 text-center text-sm text-muted dark:text-bodydark">{resolvedEmptyMessage}</p>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};
