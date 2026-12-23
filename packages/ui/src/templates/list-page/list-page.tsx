import { type ComponentPropsWithRef, type JSX, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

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
  className,
  ...restProps
}: IListPageProps): JSX.Element => {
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

  return (
    <section data-slot="list-page" className={cn('flex min-w-0 flex-col gap-5', className)} {...restProps}>
      {hasBreadcrumb ? <div data-slot="list-page-breadcrumb">{breadcrumb}</div> : null}

      <header
        data-slot="list-page-header"
        className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"
      >
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-white">{title}</h1>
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
            'flex flex-wrap items-center gap-3 rounded-card border border-ivory-line bg-surface p-3.5 shadow-mu-sm dark:border-strokedark dark:bg-boxdark',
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
