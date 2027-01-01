'use client';

import { type ComponentPropsWithRef, type JSX, type ReactNode, useMemo, useState } from 'react';
import { cn } from '../../lib/cn';
import { ListToolbarContext } from '../../lib/list-toolbar';

const hasVisibleNode = (node: ReactNode): boolean =>
  node !== undefined && node !== null && node !== false && node !== '';

export interface IListPageProps extends Omit<ComponentPropsWithRef<'section'>, 'title' | 'children'> {
  readonly breadcrumb?: ReactNode | undefined;
  readonly title: ReactNode;
  readonly subtitle?: ReactNode | undefined;
  readonly countBadge?: ReactNode | undefined;
  readonly actions?: ReactNode | undefined;
  readonly stats?: ReactNode | undefined;
  readonly banner?: ReactNode | undefined;
  readonly tabs?: ReactNode | undefined;
  readonly filters?: ReactNode | undefined;
  readonly children: ReactNode;
  readonly pagination?: ReactNode | undefined;
  readonly footer?: ReactNode | undefined;
  readonly filtersClassName?: string | undefined;
  readonly contentClassName?: string | undefined;
  /**
   * The list ends where the window ends, and everything about it is in one row: its count, its filters, its actions and
   * its columns. The title is for screen readers, because the bar above the page shows it. For a page that is one table.
   */
  readonly isFitted?: boolean | undefined;
}

export const ListPage = ({
  breadcrumb,
  title,
  subtitle,
  countBadge,
  actions,
  stats,
  banner,
  tabs,
  filters,
  children,
  pagination,
  footer,
  filtersClassName,
  contentClassName,
  isFitted = false,
  className,
  ...restProps
}: IListPageProps): JSX.Element => {
  const [countSlot, setCountSlot] = useState<HTMLElement | null>(null);
  const [viewSlot, setViewSlot] = useState<HTMLElement | null>(null);
  const toolbar = useMemo(() => ({ countSlot, viewSlot }), [countSlot, viewSlot]);
  const hasBreadcrumb = hasVisibleNode(breadcrumb);
  const hasSubtitle = hasVisibleNode(subtitle);
  const hasCountBadge = hasVisibleNode(countBadge);
  const hasActions = hasVisibleNode(actions);
  const hasStats = hasVisibleNode(stats);
  const hasBanner = hasVisibleNode(banner);
  const hasTabs = hasVisibleNode(tabs);
  const hasFilters = hasVisibleNode(filters);
  const hasPagination = hasVisibleNode(pagination);
  const hasFooter = hasVisibleNode(footer);

  if (isFitted)
    return (
      <ListToolbarContext value={toolbar}>
        <section
          data-slot="list-page"
          data-fitted=""
          className={cn(
            'flex min-w-0 flex-col gap-3 md:h-full md:min-h-0 md:overflow-clip md:[overflow-clip-margin:12px]',
            className,
          )}
          {...restProps}
        >
          {hasBreadcrumb ? <div data-slot="list-page-breadcrumb">{breadcrumb}</div> : null}
          <h1 className="sr-only">{title}</h1>
          {hasStats ? (
            <div
              data-slot="list-page-stats"
              className="animate-arrive [--from-x:-3rem] [--from-y:0rem] [&_article]:gap-0.5 [&_article]:px-3 [&_article]:py-2"
            >
              {stats}
            </div>
          ) : null}
          {hasBanner ? <div data-slot="list-page-banner">{banner}</div> : null}
          {hasTabs ? <div data-slot="list-page-tabs">{tabs}</div> : null}
          <div
            data-slot="list-page-card"
            className="flex min-w-0 flex-1 flex-col animate-arrive overflow-hidden rounded-[var(--radius-table)] bg-surface [--from-y:3rem] md:min-h-0"
          >
            <div
              data-slot="list-page-toolbar"
              className="flex flex-wrap items-start gap-2 border-b border-admin-line p-3"
            >
              <div ref={setCountSlot} className="flex min-h-11 flex-wrap items-center gap-2 empty:hidden" />
              {hasSubtitle ? (
                <div className="flex min-h-11 items-center text-xs text-admin-muted">{subtitle}</div>
              ) : null}
              {hasFilters ? (
                <div
                  className={cn(
                    // Beside the actions while there is room for it, else on a line of its own.
                    'min-w-0 max-md:order-last max-md:basis-full md:shrink md:grow md:basis-[32rem] md:[&_[data-slot=filter-bar-controls]]:min-w-0 md:[&_[data-slot=filter-bar-controls]]:flex-nowrap md:[&_[data-slot=filter-bar-controls]>*]:w-auto md:[&_[data-slot=filter-bar-controls]>*]:max-w-60 md:[&_[data-slot=filter-bar-controls]>*]:min-w-24',
                    filtersClassName,
                  )}
                >
                  {filters}
                </div>
              ) : null}
              <div
                data-slot="list-page-actions"
                className="ml-auto flex min-h-11 shrink-0 flex-wrap items-center gap-2"
              >
                {actions}
                <div ref={setViewSlot} className="flex flex-wrap items-center gap-2 empty:hidden" />
              </div>
            </div>
            <div
              data-slot="list-page-content"
              className={cn(
                'flex min-w-0 flex-1 flex-col md:min-h-0 md:overflow-hidden',
                // A list behind tabs fills the rest of the window too.
                'md:[&>[data-slot=tabs]]:min-h-0 md:[&>[data-slot=tabs]]:flex-1 md:[&>[data-slot=tabs]>[role=tabpanel][data-state=active]]:mt-0 md:[&>[data-slot=tabs]>[role=tabpanel][data-state=active]]:flex md:[&>[data-slot=tabs]>[role=tabpanel][data-state=active]]:min-h-0 md:[&>[data-slot=tabs]>[role=tabpanel][data-state=active]]:flex-1 md:[&>[data-slot=tabs]>[role=tabpanel][data-state=active]]:flex-col',
                contentClassName,
              )}
            >
              {children}
            </div>
            {hasPagination ? <div data-slot="list-page-pagination">{pagination}</div> : null}
          </div>
          {hasFooter ? <div data-slot="list-page-footer">{footer}</div> : null}
        </section>
      </ListToolbarContext>
    );

  return (
    <section
      data-slot="list-page"
      className={cn('flex min-w-0 flex-col gap-5 overflow-x-clip [overflow-clip-margin:12px]', className)}
      {...restProps}
    >
      {hasBreadcrumb ? <div data-slot="list-page-breadcrumb">{breadcrumb}</div> : null}

      <header
        data-slot="list-page-header"
        className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* From a tablet on, the bar above the page says it large. */}
            <h1 className="text-xl font-semibold tracking-tight text-ink sm:sr-only">{title}</h1>
            {hasCountBadge ? <span data-slot="list-page-count">{countBadge}</span> : null}
          </div>
          {hasSubtitle ? <div className="text-sm text-ink-muted dark:text-bodydark">{subtitle}</div> : null}
        </div>
        {hasActions ? (
          <div data-slot="list-page-actions" className="flex shrink-0 flex-wrap items-center gap-2">
            {actions}
          </div>
        ) : null}
      </header>

      {hasStats ? (
        <div data-slot="list-page-stats" className="animate-arrive [--from-x:-3rem] [--from-y:0rem]">
          {stats}
        </div>
      ) : null}

      {hasBanner ? <div data-slot="list-page-banner">{banner}</div> : null}

      {hasTabs ? <div data-slot="list-page-tabs">{tabs}</div> : null}

      {hasFilters ? (
        <div
          data-slot="list-page-filters"
          className={cn(
            'flex flex-wrap items-center gap-2 rounded-[var(--radius-table)] bg-surface p-3',
            filtersClassName,
          )}
        >
          {filters}
        </div>
      ) : null}

      <div data-slot="list-page-content" className={cn('min-w-0 animate-arrive [--from-y:3rem]', contentClassName)}>
        {children}
      </div>

      {hasPagination ? <div data-slot="list-page-pagination">{pagination}</div> : null}

      {hasFooter ? <div data-slot="list-page-footer">{footer}</div> : null}
    </section>
  );
};
