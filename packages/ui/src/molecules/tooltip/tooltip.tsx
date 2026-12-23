'use client';

import { Tooltip as TooltipPrimitive } from 'radix-ui';
import {
  createContext,
  isValidElement,
  useContext,
  type ComponentPropsWithoutRef,
  type ComponentPropsWithRef,
  type JSX,
  type ReactNode,
} from 'react';
import { cn } from '../../lib/cn';

const TooltipProviderContext = createContext<boolean>(false);

export type TooltipProviderProps = ComponentPropsWithoutRef<typeof TooltipPrimitive.Provider>;

export type TooltipTriggerProps = ComponentPropsWithRef<typeof TooltipPrimitive.Trigger>;

export interface ITooltipContentProps extends ComponentPropsWithRef<typeof TooltipPrimitive.Content> {
  readonly hasArrow?: boolean | undefined;
}

export interface ITooltipProps extends ComponentPropsWithoutRef<typeof TooltipPrimitive.Root> {
  readonly content?: ReactNode | undefined;
  readonly side?: ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>['side'] | undefined;
  readonly align?: ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>['align'] | undefined;
  readonly sideOffset?: number | undefined;
  readonly hasArrow?: boolean | undefined;
  readonly isDisabled?: boolean | undefined;
  readonly contentClassName?: string | undefined;
}

export const TooltipProvider = ({
  delayDuration = 200,
  skipDelayDuration = 300,
  children,
  ...restProps
}: TooltipProviderProps): JSX.Element => (
  <TooltipProviderContext.Provider value={true}>
    <TooltipPrimitive.Provider delayDuration={delayDuration} skipDelayDuration={skipDelayDuration} {...restProps}>
      {children}
    </TooltipPrimitive.Provider>
  </TooltipProviderContext.Provider>
);

export const TooltipTrigger = ({ ...restProps }: TooltipTriggerProps): JSX.Element => (
  <TooltipPrimitive.Trigger {...restProps} />
);

export const TooltipContent = ({
  side = 'top',
  align = 'center',
  sideOffset = 6,
  hasArrow = true,
  className,
  children,
  ...restProps
}: ITooltipContentProps): JSX.Element => (
  <TooltipPrimitive.Portal>
    <TooltipPrimitive.Content
      side={side}
      align={align}
      sideOffset={sideOffset}
      className={cn(
        'z-50 max-w-xs rounded-control border border-navy-700/65 bg-navy-950 px-3 py-1.5 text-xs leading-relaxed font-medium text-cream shadow-mu-md select-none dark:border-navy-700 dark:bg-navy-900 dark:text-white',
        className,
      )}
      {...restProps}
    >
      {children}
      {hasArrow && <TooltipPrimitive.Arrow width={10} height={5} className="fill-navy-950 dark:fill-navy-900" />}
    </TooltipPrimitive.Content>
  </TooltipPrimitive.Portal>
);

export const Tooltip = ({
  content,
  side = 'top',
  align = 'center',
  sideOffset = 6,
  hasArrow = true,
  isDisabled = false,
  delayDuration = 200,
  contentClassName,
  children,
  ...rootProps
}: ITooltipProps): JSX.Element => {
  const hasProvider = useContext(TooltipProviderContext);

  if (isDisabled) {
    return <>{children}</>;
  }

  const isTriggerElement = isValidElement(children);
  const rootElement =
    content !== undefined ? (
      <TooltipPrimitive.Root delayDuration={delayDuration} {...rootProps}>
        {isTriggerElement ? (
          <TooltipTrigger asChild>{children}</TooltipTrigger>
        ) : (
          <TooltipTrigger
            type="button"
            className="inline-flex cursor-pointer items-center rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            {children}
          </TooltipTrigger>
        )}
        <TooltipContent
          side={side}
          align={align}
          sideOffset={sideOffset}
          hasArrow={hasArrow}
          className={contentClassName}
        >
          {content}
        </TooltipContent>
      </TooltipPrimitive.Root>
    ) : (
      <TooltipPrimitive.Root delayDuration={delayDuration} {...rootProps}>
        {children}
      </TooltipPrimitive.Root>
    );

  if (hasProvider) {
    return rootElement;
  }

  return <TooltipProvider delayDuration={delayDuration}>{rootElement}</TooltipProvider>;
};
