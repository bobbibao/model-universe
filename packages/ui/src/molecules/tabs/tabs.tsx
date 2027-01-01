'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import { Tabs as TabsPrimitive } from 'radix-ui';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentPropsWithRef,
  type JSX,
  type ReactNode,
} from 'react';
import { useSlidingMark } from '../../hooks/use-sliding-mark';
import { cn } from '../../lib/cn';

export const tabsListVariants = cva('relative inline-flex max-w-full items-center overflow-x-auto no-scrollbar', {
  variants: {
    variant: {
      underline: 'w-full gap-1 border-b border-mist-line',
      pill: 'gap-1 rounded-full bg-fill p-1',
    },
  },
  defaultVariants: {
    variant: 'underline',
  },
});

export const tabsTriggerVariants = cva(
  'inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-[color,scale] duration-250 ease-mu select-none active:scale-97 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50',
  {
    variants: {
      variant: {
        underline:
          'relative text-mist-muted after:absolute after:inset-x-3.5 after:bottom-0 after:h-[3px] after:origin-center after:scale-x-0 after:rounded-t-full after:bg-mist-haze after:transition-transform after:duration-350 after:ease-mu hover:text-mist-ink hover:after:scale-x-100 data-[marked=true]:text-mist-ink data-[marked=true]:after:scale-x-0',
        pill: 'relative rounded-full text-mist-ink hover:bg-mist-deep data-[marked=true]:bg-transparent data-[marked=true]:text-mist',
      },
    },
    defaultVariants: {
      variant: 'underline',
    },
  },
);

/** After this long the mark goes back to the tab that is open: its owner kept it, or the answer is lost. */
const LONGEST_WAIT_MS = 10_000;

export type TabsVariant = NonNullable<VariantProps<typeof tabsListVariants>['variant']>;

const TabsVariantContext = createContext<TabsVariant>('underline');
/** The tab the mark lies on: the pressed one, also while its content is still on the way. */
const MarkedTabContext = createContext<string | undefined>(undefined);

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

export const TabsList = ({ variant, className, children, ...restProps }: ITabsListProps): JSX.Element => {
  const inheritedVariant = useContext(TabsVariantContext);
  const resolvedVariant = variant ?? inheritedVariant;
  const marked = useContext(MarkedTabContext);
  const { area, mark } = useSlidingMark<HTMLDivElement>(marked ?? '');

  // On a phone the row is longer than the screen, and the page may open on a tab beyond its edge.
  useEffect(() => {
    const row = area.current;
    const tab = row?.querySelector('[data-marked="true"]');
    if (!row || !tab) return;
    const [seen, wanted] = [row.getBoundingClientRect(), tab.getBoundingClientRect()];
    if (wanted.left < seen.left || wanted.right > seen.right)
      row.scrollLeft += wanted.left - seen.left - (seen.width - wanted.width) / 2;
  }, [area, marked]);

  return (
    <TabsPrimitive.List
      {...restProps}
      ref={area}
      className={cn(tabsListVariants({ variant: resolvedVariant }), className)}
    >
      <span
        ref={mark}
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute opacity-0',
          resolvedVariant === 'pill'
            ? 'rounded-full bg-lead'
            : 'after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:rounded-t-full after:bg-lead',
        )}
      />
      {children}
    </TabsPrimitive.List>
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
  const isMarked = useContext(MarkedTabContext) === restProps.value;

  return (
    <TabsPrimitive.Trigger
      data-marked={isMarked}
      className={cn(tabsTriggerVariants({ variant: resolvedVariant }), className)}
      {...restProps}
    >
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
        'mt-5 min-w-0 transition-[opacity,transform] duration-200 ease-out group-data-[leaving=true]/tabs:translate-y-1.5 group-data-[leaving=true]/tabs:opacity-35 data-[state=active]:animate-settle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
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
  const [ownValue, setOwnValue] = useState(defaultValue ?? fallbackValue);

  // A press both clicks and focuses the tab. When the owner answers later, as a page that keeps the tab in its address
  // does, the library asks for the same tab twice, and each question would become a step in the history.
  const justAsked = useRef<string>(undefined);
  const shown = value ?? ownValue;
  const [pressed, setPressed] = useState<string>();
  const askOnce = (next: string): void => {
    if (justAsked.current === next) return;
    justAsked.current = next;
    setTimeout(() => {
      justAsked.current = undefined;
    });
    setPressed(next);
    setOwnValue(next);
    onValueChange?.(next);
  };

  // The mark follows the finger, and the content comes when the page has it. An owner can also keep the old tab.
  const isLeaving = pressed !== undefined && pressed !== shown;
  useEffect(() => {
    if (pressed === undefined) return;
    const timer = setTimeout(
      () => {
        setPressed(undefined);
      },
      isLeaving ? LONGEST_WAIT_MS : 0,
    );
    return () => {
      clearTimeout(timer);
    };
  }, [isLeaving, pressed]);

  return (
    <TabsVariantContext.Provider value={variant}>
      <MarkedTabContext.Provider value={isLeaving ? pressed : shown}>
        <TabsPrimitive.Root
          data-slot="tabs"
          data-leaving={isLeaving}
          {...(shown !== undefined && { value: shown })}
          onValueChange={askOnce}
          className={cn('group/tabs flex min-w-0 flex-col', className)}
          {...restProps}
        >
          {items !== undefined && (
            <>
              <TabsList aria-label={listLabel} variant={variant} className={listClassName}>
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
      </MarkedTabContext.Provider>
    </TabsVariantContext.Provider>
  );
};
