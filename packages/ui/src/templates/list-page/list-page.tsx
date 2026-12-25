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
          className={cn('flex min-w-0 flex-col gap-3 lg:h-full lg:min-h-0', className)}
          {...restProps}
        >
          {hasBreadcrumb ? <div data-slot="list-page-breadcrumb">{breadcrumb}</div> : null}
          <h1 className="sr-only">{title}</h1>
          {hasStats ? (
            <div data-slot="list-page-stats" className="[&_article]:gap-0.5 [&_article]:px-3 [&_article]:py-2">
              {stats}
            </div>
          ) : null}
          {hasBanner ? <div data-slot="list-page-banner">{banner}</div> : null}
          {hasTabs ? <div data-slot="list-page-tabs">{tabs}</div> : null}
          <div data-slot="list-page-toolbar" className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <div ref={setCountSlot} className="flex flex-wrap items-center gap-2 empty:hidden" />
            {hasSubtitle ? <div className="text-xs text-ink-muted dark:text-bodydark">{subtitle}</div> : null}
            {hasFilters ? (
              <div
                className={cn(
                  'min-w-0 max-lg:order-last max-lg:basis-full lg:flex-1 lg:[&_[data-slot=filter-bar-controls]]:flex-nowrap lg:[&_[data-slot=filter-bar-controls]>*]:w-auto lg:[&_[data-slot=filter-bar-controls]>*]:max-w-56',
                  filtersClassName,
                )}
              >
                {filters}
              </div>
            ) : null}
            <div data-slot="list-page-actions" className="ml-auto flex shrink-0 flex-wrap items-center gap-2">
              {actions}
              <div ref={setViewSlot} className="flex flex-wrap items-center gap-2 empty:hidden" />
            </div>
          </div>
          <div
            data-slot="list-page-content"
            className={cn(
              'flex min-w-0 flex-1 flex-col gap-3 lg:min-h-0 lg:overflow-y-auto',
              // A list behind tabs fills the rest of the window too.
              'lg:[&>[data-slot=tabs]]:min-h-0 lg:[&>[data-slot=tabs]]:flex-1 lg:[&>[data-slot=tabs]>[role=tabpanel][data-state=active]]:flex lg:[&>[data-slot=tabs]>[role=tabpanel][data-state=active]]:min-h-0 lg:[&>[data-slot=tabs]>[role=tabpanel][data-state=active]]:flex-1 lg:[&>[data-slot=tabs]>[role=tabpanel][data-state=active]]:flex-col',
              contentClassName,
            )}
          >
            {children}
          </div>
          {hasPagination ? <div data-slot="list-page-pagination">{pagination}</div> : null}
          {hasFooter ? <div data-slot="list-page-footer">{footer}</div> : null}
        </section>
      </ListToolbarContext>
    );

  return (
    <section data-slot="list-page" className={cn('flex min-w-0 flex-col gap-4', className)} {...restProps}>
      {hasBreadcrumb ? <div data-slot="list-page-breadcrumb">{breadcrumb}</div> : null}

      <header
        data-slot="list-page-header"
        className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"
      >
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-tight text-ink dark:text-white">{title}</h1>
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

      {hasStats ? <div data-slot="list-page-stats">{stats}</div> : null}

      {hasBanner ? <div data-slot="list-page-banner">{banner}</div> : null}

      {hasTabs ? <div data-slot="list-page-tabs">{tabs}</div> : null}

      {hasFilters ? (
        <div
          data-slot="list-page-filters"
          className={cn(
            'flex flex-wrap items-center gap-3 rounded-card border border-ivory-line bg-surface p-2.5 shadow-mu-sm dark:border-strokedark dark:bg-boxdark',
            filtersClassName,
          )}
        >
          {filters}
        </div>
      ) : null}

      <div data-slot="list-page-content" className={cn('min-w-0', contentClassName)}>
        {children}
      </div>

      {hasPagination ? <div data-slot="list-page-pagination">{pagination}</div> : null}

      {hasFooter ? <div data-slot="list-page-footer">{footer}</div> : null}
    </section>
  );
};
