import { type ComponentPropsWithRef, type JSX, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

const hasVisibleNode = (node: ReactNode): boolean =>
  node !== undefined && node !== null && node !== false && node !== '';

export interface ICheckoutLayoutProps extends Omit<ComponentPropsWithRef<'section'>, 'children'> {
  readonly breadcrumb?: ReactNode | undefined;
  readonly header?: ReactNode | undefined;
  readonly stepper?: ReactNode | undefined;
  readonly banner?: ReactNode | undefined;
  readonly children: ReactNode;
  readonly summary?: ReactNode | undefined;
  readonly summaryAriaLabel?: string | undefined;
  readonly mobileSummaryBar?: ReactNode | undefined;
  readonly footer?: ReactNode | undefined;
  readonly contentClassName?: string | undefined;
  readonly summaryClassName?: string | undefined;
}

export const CheckoutLayout = ({
  breadcrumb,
  header,
  stepper,
  banner,
  children,
  summary,
  summaryAriaLabel = 'Tóm tắt đơn hàng',
  mobileSummaryBar,
  footer,
  contentClassName,
  summaryClassName,
  className,
  ...restProps
}: ICheckoutLayoutProps): JSX.Element => {
  const hasBreadcrumb = hasVisibleNode(breadcrumb);
  const hasHeader = hasVisibleNode(header);
  const hasStepper = hasVisibleNode(stepper);
  const hasBanner = hasVisibleNode(banner);
  const hasSummary = hasVisibleNode(summary);
  const hasMobileSummaryBar = hasVisibleNode(mobileSummaryBar);
  const hasFooter = hasVisibleNode(footer);
  const hasTopZone = hasBreadcrumb || hasHeader || hasStepper || hasBanner;

  return (
    <section
      data-slot="checkout-layout"
      className={cn('mu-wrap py-6 sm:py-8', hasMobileSummaryBar ? 'pb-28 lg:pb-8' : '', className)}
      {...restProps}
    >
      {hasTopZone ? (
        <div data-slot="checkout-top-zone" className="mb-6 flex flex-col gap-4">
          {hasBreadcrumb ? <div>{breadcrumb}</div> : null}
          {hasHeader ? <div>{header}</div> : null}
          {hasStepper ? <div data-slot="checkout-stepper">{stepper}</div> : null}
          {hasBanner ? <div data-slot="checkout-banner">{banner}</div> : null}
        </div>
      ) : null}

      <div
        data-slot="checkout-grid"
        className={cn(
          'grid grid-cols-1 items-start gap-6',
          hasSummary ? 'lg:grid-cols-[minmax(0,1fr)_380px] xl:grid-cols-[minmax(0,1fr)_420px]' : '',
        )}
      >
        <div data-slot="checkout-main" className={cn('min-w-0 space-y-6', contentClassName)}>
          {children}
        </div>

        {hasSummary ? (
          <aside
            data-slot="checkout-summary"
            aria-label={summaryAriaLabel}
            className={cn('min-w-0 space-y-4 lg:sticky lg:top-24', summaryClassName)}
          >
            {summary}
          </aside>
        ) : null}
      </div>

      {hasFooter ? (
        <div data-slot="checkout-footer" className="mt-8">
          {footer}
        </div>
      ) : null}

      {hasMobileSummaryBar ? (
        <div
          data-slot="checkout-mobile-bar"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-ivory-line bg-surface/95 px-4 py-3 shadow-mu-md backdrop-blur-sm lg:hidden dark:border-strokedark dark:bg-boxdark/95"
        >
          {mobileSummaryBar}
        </div>
      ) : null}
    </section>
  );
};
