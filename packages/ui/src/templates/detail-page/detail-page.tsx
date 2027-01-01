import { type ComponentPropsWithRef, type JSX, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

const hasVisibleNode = (node: ReactNode): boolean =>
  node !== undefined && node !== null && node !== false && node !== '';

export interface IDetailPageProps extends Omit<ComponentPropsWithRef<'article'>, 'title' | 'children'> {
  readonly breadcrumb?: ReactNode | undefined;
  readonly backAction?: ReactNode | undefined;
  readonly title: ReactNode;
  readonly subtitle?: ReactNode | undefined;
  readonly status?: ReactNode | undefined;
  readonly meta?: ReactNode | undefined;
  readonly actions?: ReactNode | undefined;
  readonly children: ReactNode;
  readonly aside?: ReactNode | undefined;
  readonly asideAriaLabel?: string | undefined;
  readonly footer?: ReactNode | undefined;
  readonly contentClassName?: string | undefined;
  readonly asideClassName?: string | undefined;
}

export const DetailPage = ({
  breadcrumb,
  backAction,
  title,
  subtitle,
  status,
  meta,
  actions,
  children,
  aside,
  asideAriaLabel = 'Thông tin bên cạnh',
  footer,
  contentClassName,
  asideClassName,
  className,
  ...restProps
}: IDetailPageProps): JSX.Element => {
  const hasBreadcrumb = hasVisibleNode(breadcrumb);
  const hasBackAction = hasVisibleNode(backAction);
  const hasTopNav = hasBreadcrumb || hasBackAction;
  const hasSubtitle = hasVisibleNode(subtitle);
  const hasStatus = hasVisibleNode(status);
  const hasMeta = hasVisibleNode(meta);
  const hasActions = hasVisibleNode(actions);
  const hasAside = hasVisibleNode(aside);
  const hasFooter = hasVisibleNode(footer);

  return (
    <article
      data-slot="detail-page"
      className={cn('flex min-w-0 flex-col gap-5 overflow-x-clip [overflow-clip-margin:12px]', className)}
      {...restProps}
    >
      {hasTopNav ? (
        <div data-slot="detail-page-nav" className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            {hasBackAction ? <div data-slot="detail-page-back">{backAction}</div> : null}
            {hasBreadcrumb ? <div data-slot="detail-page-breadcrumb">{breadcrumb}</div> : null}
          </div>
        </div>
      ) : null}

      <header
        data-slot="detail-page-header"
        className="flex flex-col gap-4 animate-arrive rounded-mist bg-surface p-5 [--from-x:-3.5rem] [--from-y:0rem] sm:p-6"
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-white">{title}</h1>
              {hasStatus ? <div data-slot="detail-page-status">{status}</div> : null}
            </div>
            {hasSubtitle ? <div className="text-sm text-ink-muted dark:text-bodydark">{subtitle}</div> : null}
          </div>

          {hasActions ? (
            <div data-slot="detail-page-actions" className="flex shrink-0 flex-wrap items-center gap-2">
              {actions}
            </div>
          ) : null}
        </div>

        {hasMeta ? (
          <div data-slot="detail-page-meta" className="border-t border-ivory-line pt-4 dark:border-strokedark">
            {meta}
          </div>
        ) : null}
      </header>

      <div
        data-slot="detail-page-body"
        className={cn(
          'grid grid-cols-1 items-start gap-6',
          hasAside ? 'lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]' : '',
        )}
      >
        <div
          data-slot="detail-page-main"
          className={cn('min-w-0 animate-arrive space-y-5 [--from-y:3.5rem] [animation-delay:70ms]', contentClassName)}
        >
          {children}
        </div>

        {hasAside ? (
          <aside
            data-slot="detail-page-aside"
            aria-label={asideAriaLabel}
            className={cn(
              'min-w-0 animate-arrive space-y-5 [--from-x:4rem] [--from-y:0rem] [animation-delay:130ms] lg:sticky lg:top-0',
              asideClassName,
            )}
          >
            {aside}
          </aside>
        ) : null}
      </div>

      {hasFooter ? <div data-slot="detail-page-footer">{footer}</div> : null}
    </article>
  );
};
