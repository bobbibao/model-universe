'use client';

import { DropdownMenu as DropdownMenuPrimitive } from 'radix-ui';
import {
  isValidElement,
  type ComponentPropsWithoutRef,
  type ComponentPropsWithRef,
  type JSX,
  type ReactNode,
} from 'react';
import { Icon } from '../../atoms/icon';
import { cn } from '../../lib/cn';

export type DropdownMenuTone = 'default' | 'danger';

export interface IDropdownActionItem {
  readonly id?: string | undefined;
  readonly kind?: 'item' | 'separator' | 'label' | undefined;
  readonly label?: ReactNode | undefined;
  readonly leadingIcon?: ReactNode | undefined;
  readonly shortcut?: string | undefined;
  readonly tone?: DropdownMenuTone | undefined;
  readonly isDisabled?: boolean | undefined;
  readonly onSelect?: ((event: Event) => void) | undefined;
}

export interface IDropdownMenuProps extends ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Root> {
  readonly trigger?: ReactNode | undefined;
  readonly items?: readonly IDropdownActionItem[] | undefined;
  readonly align?: ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Content>['align'] | undefined;
  readonly side?: ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Content>['side'] | undefined;
  readonly sideOffset?: number | undefined;
  readonly contentClassName?: string | undefined;
}

export type DropdownMenuTriggerProps = ComponentPropsWithRef<typeof DropdownMenuPrimitive.Trigger>;

export type DropdownMenuContentProps = ComponentPropsWithRef<typeof DropdownMenuPrimitive.Content>;

export interface IDropdownMenuItemProps extends Omit<
  ComponentPropsWithRef<typeof DropdownMenuPrimitive.Item>,
  'disabled'
> {
  readonly tone?: DropdownMenuTone | undefined;
  readonly leadingIcon?: ReactNode | undefined;
  readonly shortcut?: string | undefined;
  readonly isDisabled?: boolean | undefined;
  readonly disabled?: boolean | undefined;
}

export interface IDropdownMenuCheckboxItemProps extends Omit<
  ComponentPropsWithRef<typeof DropdownMenuPrimitive.CheckboxItem>,
  'disabled'
> {
  readonly isDisabled?: boolean | undefined;
  readonly disabled?: boolean | undefined;
}

export type DropdownMenuLabelProps = ComponentPropsWithRef<typeof DropdownMenuPrimitive.Label>;

export type DropdownMenuSeparatorProps = ComponentPropsWithRef<typeof DropdownMenuPrimitive.Separator>;

export type DropdownMenuGroupProps = ComponentPropsWithRef<typeof DropdownMenuPrimitive.Group>;

export const DropdownMenuTrigger = ({ className, ...restProps }: DropdownMenuTriggerProps): JSX.Element => (
  <DropdownMenuPrimitive.Trigger className={className} {...restProps} />
);

export const DropdownMenuGroup = ({ ...restProps }: DropdownMenuGroupProps): JSX.Element => (
  <DropdownMenuPrimitive.Group {...restProps} />
);

export const DropdownMenuContent = ({
  align = 'end',
  sideOffset = 6,
  className,
  ...restProps
}: DropdownMenuContentProps): JSX.Element => (
  <DropdownMenuPrimitive.Portal>
    <DropdownMenuPrimitive.Content
      align={align}
      sideOffset={sideOffset}
      className={cn(
        'z-50 min-w-52 origin-(--radix-dropdown-menu-content-transform-origin) overflow-hidden rounded-card border border-line bg-surface p-1.5 text-ink shadow-mu-md outline-none data-[state=closed]:animate-close data-[state=open]:animate-open dark:border-strokedark dark:bg-boxdark dark:text-white',
        className,
      )}
      {...restProps}
    />
  </DropdownMenuPrimitive.Portal>
);

export const DropdownMenuItem = ({
  tone = 'default',
  leadingIcon,
  shortcut,
  isDisabled,
  disabled: isNativeDisabled,
  className,
  children,
  ...restProps
}: IDropdownMenuItemProps): JSX.Element => {
  const isItemDisabled = isDisabled ?? isNativeDisabled ?? false;
  const isDanger = tone === 'danger';
  const hasLeadingIcon = leadingIcon !== undefined && leadingIcon !== null && leadingIcon !== false;

  return (
    <DropdownMenuPrimitive.Item
      disabled={isItemDisabled}
      className={cn(
        'relative flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-control px-3 py-2 text-sm font-medium outline-none select-none transition-colors duration-150 ease-mu data-[disabled]:pointer-events-none data-[disabled]:opacity-45',
        isDanger
          ? 'text-danger data-[highlighted]:bg-danger/10 dark:text-rose-300 dark:data-[highlighted]:bg-danger/20'
          : 'text-ink data-[highlighted]:bg-fill data-[highlighted]:text-ink dark:text-bodydark1 dark:data-[highlighted]:bg-meta-4 dark:data-[highlighted]:text-white',
        className,
      )}
      {...restProps}
    >
      {hasLeadingIcon && (
        <span aria-hidden="true" className="inline-flex shrink-0 items-center opacity-85">
          {leadingIcon}
        </span>
      )}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {shortcut !== undefined && (
        <span className="ml-auto shrink-0 text-xs tracking-wider text-muted dark:text-bodydark">{shortcut}</span>
      )}
    </DropdownMenuPrimitive.Item>
  );
};

export const DropdownMenuCheckboxItem = ({
  isDisabled,
  disabled: isNativeDisabled,
  className,
  children,
  ...restProps
}: IDropdownMenuCheckboxItemProps): JSX.Element => {
  const isItemDisabled = isDisabled ?? isNativeDisabled ?? false;

  return (
    <DropdownMenuPrimitive.CheckboxItem
      disabled={isItemDisabled}
      className={cn(
        'relative flex min-h-11 w-full cursor-pointer items-center rounded-control py-2 pr-3 pl-9 text-sm font-medium text-ink outline-none select-none transition-colors duration-150 ease-mu data-[disabled]:pointer-events-none data-[disabled]:opacity-45 data-[highlighted]:bg-fill dark:text-bodydark1 dark:data-[highlighted]:bg-meta-4 dark:data-[highlighted]:text-white',
        className,
      )}
      {...restProps}
    >
      <span className="pointer-events-none absolute left-3 inline-flex h-4 w-4 items-center justify-center text-brand dark:text-brand-glow">
        <DropdownMenuPrimitive.ItemIndicator>
          <Icon name="check" size={16} />
        </DropdownMenuPrimitive.ItemIndicator>
      </span>
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </DropdownMenuPrimitive.CheckboxItem>
  );
};

export const DropdownMenuLabel = ({ className, ...restProps }: DropdownMenuLabelProps): JSX.Element => (
  <DropdownMenuPrimitive.Label
    className={cn('px-3 py-1.5 text-xs font-semibold tracking-wide text-muted uppercase dark:text-bodydark', className)}
    {...restProps}
  />
);

export const DropdownMenuSeparator = ({ className, ...restProps }: DropdownMenuSeparatorProps): JSX.Element => (
  <DropdownMenuPrimitive.Separator
    className={cn('my-1.5 h-px bg-ivory-line dark:bg-strokedark', className)}
    {...restProps}
  />
);

export const DropdownMenu = ({
  trigger,
  items,
  align = 'end',
  side,
  sideOffset = 6,
  contentClassName,
  children,
  ...rootProps
}: IDropdownMenuProps): JSX.Element => {
  const isDeclarative = trigger !== undefined && items !== undefined;

  if (!isDeclarative) {
    return <DropdownMenuPrimitive.Root {...rootProps}>{children}</DropdownMenuPrimitive.Root>;
  }

  const isTriggerElement = isValidElement(trigger);

  return (
    <DropdownMenuPrimitive.Root {...rootProps}>
      {isTriggerElement ? (
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      ) : (
        <DropdownMenuTrigger className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-line-strong bg-surface px-3.5 text-sm font-medium text-ink transition-colors hover:bg-fill/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:border-form-strokedark dark:bg-boxdark dark:text-white">
          {trigger}
        </DropdownMenuTrigger>
      )}
      <DropdownMenuContent align={align} side={side} sideOffset={sideOffset} className={contentClassName}>
        {items.map((item, index) => {
          const itemKey = item.id ?? `${item.kind ?? 'item'}-${index}`;
          if (item.kind === 'separator') {
            return <DropdownMenuSeparator key={itemKey} />;
          }
          if (item.kind === 'label') {
            return <DropdownMenuLabel key={itemKey}>{item.label}</DropdownMenuLabel>;
          }
          return (
            <DropdownMenuItem
              key={itemKey}
              tone={item.tone}
              leadingIcon={item.leadingIcon}
              shortcut={item.shortcut}
              isDisabled={item.isDisabled}
              onSelect={item.onSelect}
            >
              {item.label}
            </DropdownMenuItem>
          );
        })}
        {children}
      </DropdownMenuContent>
    </DropdownMenuPrimitive.Root>
  );
};
