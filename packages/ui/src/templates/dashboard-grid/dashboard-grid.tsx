import { cva, type VariantProps } from 'class-variance-authority';
import { type ComponentPropsWithRef, type JSX, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

const hasVisibleNode = (node: ReactNode): boolean =>
  node !== undefined && node !== null && node !== false && node !== '';

export const dashboardGridItemVariants = cva('min-w-0', {
  variants: {
    colSpan: {
      full: 'lg:col-span-12',
      half: 'lg:col-span-6',
      third: 'lg:col-span-4',
      twoThirds: 'lg:col-span-8',
      quarter: 'lg:col-span-3',
      threeQuarters: 'lg:col-span-9',
    },
  },
  defaultVariants: {
    colSpan: 'full',
  },
});

export type DashboardGridColSpan = NonNullable<VariantProps<typeof dashboardGridItemVariants>['colSpan']>;
export type DashboardKpiColumns = 4 | 6;

const KPI_COLUMN_CLASSES: Record<DashboardKpiColumns, string> = {
  4: 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4',
  6: 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6',
};

export interface IDashboardGridItemProps
  extends ComponentPropsWithRef<'div'>, VariantProps<typeof dashboardGridItemVariants> {
  readonly colSpan?: DashboardGridColSpan | undefined;
}

export const DashboardGridItem = ({
  colSpan = 'full',
  className,
  children,
  ...restProps
}: IDashboardGridItemProps): JSX.Element => (
  <div
    data-slot="dashboard-grid-item"
    data-col-span={colSpan}
    className={cn(dashboardGridItemVariants({ colSpan }), className)}
    {...restProps}
  >
    {children}
  </div>
);

export interface IDashboardGridProps extends Omit<ComponentPropsWithRef<'section'>, 'title' | 'children'> {
  readonly header?: ReactNode | undefined;
  readonly title?: ReactNode | undefined;
  readonly subtitle?: ReactNode | undefined;
  readonly periodBar?: ReactNode | undefined;
  readonly actions?: ReactNode | undefined;
  readonly notices?: ReactNode | undefined;
  readonly kpis?: ReactNode | undefined;
  readonly kpiColumns?: DashboardKpiColumns | undefined;
  readonly kpisClassName?: string | undefined;
  readonly gridClassName?: string | undefined;
  readonly children: ReactNode;
}

export const DashboardGrid = ({
  header,
  title,
  subtitle,
  periodBar,
  actions,
  notices,
  kpis,
  kpiColumns = 4,
  kpisClassName,
  gridClassName,
  className,
  children,
  ...restProps
}: IDashboardGridProps): JSX.Element => {
  const hasCustomHeader = hasVisibleNode(header);
  const hasTitle = hasVisibleNode(title);
  const hasSubtitle = hasVisibleNode(subtitle);
  const hasPeriodBar = hasVisibleNode(periodBar);
  const hasActions = hasVisibleNode(actions);
  const hasStructuredHeader = hasTitle || hasSubtitle || hasActions;
  const hasNotices = hasVisibleNode(notices);
  const hasKpis = hasVisibleNode(kpis);

  return (
    <section data-slot="dashboard-grid-page" className={cn('flex min-w-0 flex-col gap-6', className)} {...restProps}>
      {hasNotices ? (
        <div data-slot="dashboard-notices" className="space-y-3">
          {notices}
        </div>
      ) : null}

      {hasCustomHeader ? (
        <div data-slot="dashboard-header">{header}</div>
      ) : hasStructuredHeader ? (
        <header
          data-slot="dashboard-header"
          className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"
        >
          <div className="min-w-0 space-y-1">
            {hasTitle ? (
              <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-white">{title}</h1>
            ) : null}
            {hasSubtitle ? <div className="text-sm text-ink-muted dark:text-bodydark">{subtitle}</div> : null}
          </div>
          {hasActions ? (
            <div data-slot="dashboard-actions" className="flex shrink-0 flex-wrap items-center gap-2">
              {actions}
            </div>
          ) : null}
        </header>
      ) : null}

      {hasPeriodBar ? <div data-slot="dashboard-period-bar">{periodBar}</div> : null}

      {hasKpis ? (
        <div data-slot="dashboard-kpis" className={cn(KPI_COLUMN_CLASSES[kpiColumns], kpisClassName)}>
          {kpis}
        </div>
      ) : null}

      <div data-slot="dashboard-grid" className={cn('grid grid-cols-1 gap-5 lg:grid-cols-12', gridClassName)}>
        {children}
      </div>
    </section>
  );
};
