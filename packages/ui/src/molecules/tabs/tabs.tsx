'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import { Tabs as TabsPrimitive } from 'radix-ui';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ComponentPropsWithRef,
  type JSX,
  type ReactNode,
} from 'react';
import { cn } from '../../lib/cn';

export const tabsListVariants = cva('relative inline-flex max-w-full items-center overflow-x-auto no-scrollbar', {
  variants: {
    variant: {
      underline: 'w-full gap-1 border-b border-ivory-line dark:border-strokedark',
      pill: 'gap-1 rounded-control bg-fill p-1 dark:bg-boxdark-2',
    },
  },
  defaultVariants: {
    variant: 'underline',
  },
});

export const tabsTriggerVariants = cva(
  'inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors duration-150 ease-mu select-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50',
  {
    variants: {
      variant: {
        underline:
          '-mb-px border-b-2 border-transparent text-ink-muted hover:text-ink data-[state=active]:border-navy-900 data-[state=active]:bg-fill/55 data-[state=active]:font-semibold data-[state=active]:text-navy-900 dark:text-bodydark dark:hover:text-white dark:data-[state=active]:border-brand-glow dark:data-[state=active]:bg-navy-800/40 dark:data-[state=active]:text-white',
        pill: 'rounded-[8px] text-ink-muted hover:text-ink data-[state=active]:bg-surface data-[state=active]:font-semibold data-[state=active]:text-ink data-[state=active]:shadow-mu-sm dark:text-bodydark dark:hover:text-white dark:data-[state=active]:bg-boxdark dark:data-[state=active]:text-white',
      },
    },
    defaultVariants: {
      variant: 'underline',
    },
  },
);

export type TabsVariant = NonNullable<VariantProps<typeof tabsListVariants>['variant']>;

const TabsVariantContext = createContext<TabsVariant>('underline');

export interface ITabItem {
  readonly value: string;
  readonly label: ReactNode;
  readonly content?: ReactNode | undefined;
  readonly badge?: ReactNode | undefined;
  readonly icon?: ReactNode | undefined;
  readonly isDisabled?: boolean | undefined;
}

export interface ITabsProps extends Omit<ComponentPropsWithRef<typeof TabsPrimitive.Root>, 'defaultValue'> {
  readonly items?: readonly ITabItem[] | undefined;
  readonly defaultValue?: string | undefined;
  readonly variant?: TabsVariant | undefined;
  readonly listLabel?: string | undefined;
  readonly listClassName?: string | undefined;
  readonly panelClassName?: string | undefined;
  readonly shouldKeepMounted?: boolean | undefined;
}

export interface ITabsListProps
  extends ComponentPropsWithRef<typeof TabsPrimitive.List>, VariantProps<typeof tabsListVariants> {}

export interface ITabsTriggerProps
  extends ComponentPropsWithRef<typeof TabsPrimitive.Trigger>, VariantProps<typeof tabsTriggerVariants> {
  readonly icon?: ReactNode | undefined;
  readonly badge?: ReactNode | undefined;
}

export interface ITabsContentProps extends ComponentPropsWithRef<typeof TabsPrimitive.Content> {
  readonly shouldKeepMounted?: boolean | undefined;
}

export const TabsList = ({ variant, className, ...restProps }: ITabsListProps): JSX.Element => {
  const inheritedVariant = useContext(TabsVariantContext);
  const resolvedVariant = variant ?? inheritedVariant;

  return (
    <TabsPrimitive.List className={cn(tabsListVariants({ variant: resolvedVariant }), className)} {...restProps} />
  );
};

export const TabsTrigger = ({
  variant,
  icon,
  badge,
  className,
  children,
  ...restProps
}: ITabsTriggerProps): JSX.Element => {
  const inheritedVariant = useContext(TabsVariantContext);
  const resolvedVariant = variant ?? inheritedVariant;
  const hasIcon = icon !== undefined && icon !== null && icon !== false;
  const hasBadge = badge !== undefined && badge !== null && badge !== false;

  return (
    <TabsPrimitive.Trigger className={cn(tabsTriggerVariants({ variant: resolvedVariant }), className)} {...restProps}>
      {hasIcon && (
        <span aria-hidden="true" className="inline-flex shrink-0 items-center">
          {icon}
        </span>
      )}
      <span>{children}</span>
      {hasBadge && <span className="inline-flex shrink-0 items-center text-xs font-medium tabular-nums">{badge}</span>}
    </TabsPrimitive.Trigger>
  );
};

export const TabsContent = ({
  shouldKeepMounted = false,
  forceMount,
  className,
  ...restProps
}: ITabsContentProps): JSX.Element => {
  const isForceMounted = forceMount ?? (shouldKeepMounted ? true : undefined);

  return (
    <TabsPrimitive.Content
      forceMount={isForceMounted}
      className={cn(
        'mt-4 min-w-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
        isForceMounted === true ? 'data-[state=inactive]:hidden' : '',
        className,
      )}
      {...restProps}
    />
  );
};

export const Tabs = ({
  items,
  value,
  defaultValue,
  variant = 'underline',
  listLabel,
  listClassName,
  panelClassName,
  shouldKeepMounted = false,
  onValueChange,
  className,
  children,
  ...restProps
}: ITabsProps): JSX.Element => {
  const firstEnabledItem = items?.find((item) => item.isDisabled !== true);
  const fallbackValue = firstEnabledItem?.value ?? items?.[0]?.value;

  // A press both clicks and focuses the tab. When the owner answers later, as a page that keeps the tab in its address
  // does, the library asks for the same tab twice, and each question would become a step in the history.
  const justAsked = useRef<string>(undefined);
  const askOnce = (next: string): void => {
    if (justAsked.current === next) return;
    justAsked.current = next;
    setTimeout(() => {
      justAsked.current = undefined;
    });
    onValueChange?.(next);
  };

  // On a phone the row is longer than the screen, and the page may open on a tab beyond its edge.
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = list.current;
    const tab = row?.querySelector('[data-state="active"]');
    if (!row || !tab) return;
    const [seen, wanted] = [row.getBoundingClientRect(), tab.getBoundingClientRect()];
    if (wanted.left < seen.left || wanted.right > seen.right)
      row.scrollLeft += wanted.left - seen.left - (seen.width - wanted.width) / 2;
  }, [value]);

  const resolvedDefaultValue = value === undefined ? (defaultValue ?? fallbackValue) : defaultValue;

  return (
    <TabsVariantContext.Provider value={variant}>
      <TabsPrimitive.Root
        data-slot="tabs"
        value={value}
        defaultValue={resolvedDefaultValue}
        onValueChange={askOnce}
        className={cn('flex min-w-0 flex-col', className)}
        {...restProps}
      >
        {items !== undefined && (
          <>
            <TabsList ref={list} aria-label={listLabel} variant={variant} className={listClassName}>
              {items.map((item) => (
                <TabsTrigger
                  key={item.value}
                  value={item.value}
                  variant={variant}
                  icon={item.icon}
                  badge={item.badge}
                  disabled={item.isDisabled}
                  {...(item.content === undefined && { 'aria-controls': undefined })}
                >
                  {item.label}
                </TabsTrigger>
              ))}
            </TabsList>
            {items.map((item) =>
              item.content !== undefined ? (
                <TabsContent
                  key={item.value}
                  value={item.value}
                  shouldKeepMounted={shouldKeepMounted}
                  className={panelClassName}
                >
                  {item.content}
                </TabsContent>
              ) : null,
            )}
          </>
        )}
        {children}
      </TabsPrimitive.Root>
    </TabsVariantContext.Provider>
  );
};
