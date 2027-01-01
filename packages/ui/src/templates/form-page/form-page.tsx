import { type ComponentPropsWithRef, type JSX, type ReactNode, type SubmitEventHandler } from 'react';
import { cn } from '../../lib/cn';

const hasVisibleNode = (node: ReactNode): boolean =>
  node !== undefined && node !== null && node !== false && node !== '';

export interface IFormPageSectionProps extends Omit<ComponentPropsWithRef<'section'>, 'title' | 'children'> {
  readonly title: ReactNode;
  readonly description?: ReactNode | undefined;
  readonly actions?: ReactNode | undefined;
  /** `mist`: the soft blue card without an edge, of the admin pages in the new look. */
  readonly look?: 'paper' | 'mist' | undefined;
  readonly children: ReactNode;
}

export const FormPageSection = ({
  title,
  description,
  actions,
  look = 'paper',
  children,
  className,
  ...restProps
}: IFormPageSectionProps): JSX.Element => {
  const hasDescription = hasVisibleNode(description);
  const hasActions = hasVisibleNode(actions);
  const isMist = look === 'mist';

  return (
    <section
      data-slot="form-page-section"
      className={cn(
        isMist
          ? 'flex flex-col rounded-mist bg-mist-card p-5 text-mist-ink sm:p-6'
          : 'rounded-mist bg-surface p-5 sm:p-6',
        className,
      )}
      {...restProps}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2
            className={cn(
              'font-semibold',
              isMist ? 'text-xl tracking-tight text-mist-ink' : 'text-lg tracking-tight text-ink',
            )}
          >
            {title}
          </h2>
          {hasDescription ? (
            <div className={cn('mt-1 text-sm', isMist ? 'text-mist-muted' : 'text-ink-muted dark:text-bodydark')}>
              {description}
            </div>
          ) : null}
        </div>
        {hasActions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {/* In the new look a card may be higher than its content; a part with `grow` then takes the room. */}
      <div className={cn('mt-5', isMist ? 'flex grow flex-col gap-4' : 'space-y-4')}>{children}</div>
    </section>
  );
};

export interface IFormPageProps extends Omit<ComponentPropsWithRef<'div'>, 'title' | 'children' | 'onSubmit'> {
  readonly breadcrumb?: ReactNode | undefined;
  readonly title: ReactNode;
  readonly subtitle?: ReactNode | undefined;
  readonly actions?: ReactNode | undefined;
  readonly banner?: ReactNode | undefined;
  readonly children: ReactNode;
  readonly aside?: ReactNode | undefined;
  readonly asideAriaLabel?: string | undefined;
  readonly footerActions?: ReactNode | undefined;
  readonly statusText?: ReactNode | undefined;
  readonly onSubmit?: SubmitEventHandler<HTMLFormElement> | undefined;
  readonly isSubmitting?: boolean | undefined;
  readonly contentClassName?: string | undefined;
  readonly asideClassName?: string | undefined;
}

export const FormPage = ({
  breadcrumb,
  title,
  subtitle,
  actions,
  banner,
  children,
  aside,
  asideAriaLabel = 'Hướng dẫn điền',
  footerActions,
  statusText,
  onSubmit,
  isSubmitting = false,
  contentClassName,
  asideClassName,
  className,
  ...restProps
}: IFormPageProps): JSX.Element => {
  const hasBreadcrumb = hasVisibleNode(breadcrumb);
  const hasSubtitle = hasVisibleNode(subtitle);
  const hasActions = hasVisibleNode(actions);
  const hasBanner = hasVisibleNode(banner);
  const hasAside = hasVisibleNode(aside);
  const hasFooterActions = hasVisibleNode(footerActions);
  const hasStatusText = hasVisibleNode(statusText);
  const hasFooterBar = hasFooterActions || hasStatusText;
  const hasSubmitHandler = onSubmit !== undefined;

  const bodyContent = (
    <>
      <div
        data-slot="form-page-body"
        className={cn(
          'grid grid-cols-1 items-start gap-6',
          hasAside ? 'lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_360px]' : '',
        )}
      >
        <div
          data-slot="form-page-main"
          className={cn('min-w-0 animate-arrive space-y-5 [--from-y:3.5rem] [animation-delay:70ms]', contentClassName)}
        >
          {children}
        </div>

        {hasAside ? (
          <aside
            data-slot="form-page-aside"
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

      {hasFooterBar ? (
        <div
          data-slot="form-page-footer"
          className={cn(
            'sticky bottom-0 z-20 mt-6 flex flex-wrap items-center gap-3 rounded-mist border border-mist-line bg-surface/90 px-5 py-3.5 shadow-mu-md backdrop-blur-md',
            hasStatusText ? 'justify-between' : 'justify-end',
          )}
        >
          {hasStatusText ? (
            <div data-slot="form-page-status" role="status" className="text-sm text-ink-muted dark:text-bodydark">
              {statusText}
            </div>
          ) : null}
          {hasFooterActions ? (
            <div data-slot="form-page-footer-actions" className="flex flex-wrap items-center gap-2.5">
              {footerActions}
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );

  return (
    <div data-slot="form-page" className={cn('flex min-w-0 flex-col gap-5', className)} {...restProps}>
      {hasBreadcrumb ? <div data-slot="form-page-breadcrumb">{breadcrumb}</div> : null}

      <header
        data-slot="form-page-header"
        className="flex animate-arrive flex-col [--from-x:-3.5rem] [--from-y:0rem] gap-3 sm:flex-row sm:items-start sm:justify-between"
      >
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-ink dark:text-white">{title}</h1>
          {hasSubtitle ? <div className="text-sm text-ink-muted dark:text-bodydark">{subtitle}</div> : null}
        </div>
        {hasActions ? (
          <div data-slot="form-page-actions" className="flex shrink-0 flex-wrap items-center gap-2">
            {actions}
          </div>
        ) : null}
      </header>

      {hasBanner ? <div data-slot="form-page-banner">{banner}</div> : null}

      {hasSubmitHandler ? (
        <form noValidate onSubmit={onSubmit} aria-busy={isSubmitting || undefined} className="min-w-0">
          {bodyContent}
        </form>
      ) : (
        <div aria-busy={isSubmitting || undefined} className="min-w-0">
          {bodyContent}
        </div>
      )}
    </div>
  );
};
