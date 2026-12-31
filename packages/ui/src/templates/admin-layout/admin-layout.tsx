import { type ComponentPropsWithRef, type JSX, type ReactNode } from 'react';
import { Icon } from '../../atoms/icon';
import { IconButton } from '../../atoms/icon-button';
import { cn } from '../../lib/cn';

const hasVisibleNode = (node: ReactNode): boolean =>
  node !== undefined && node !== null && node !== false && node !== '';

export interface IAdminLayoutProps extends Omit<ComponentPropsWithRef<'div'>, 'children'> {
  readonly sidebar?: ReactNode | undefined;
  readonly mobileSidebar?: ReactNode | undefined;
  readonly headerStart?: ReactNode | undefined;
  readonly headerCenter?: ReactNode | undefined;
  readonly headerEnd?: ReactNode | undefined;
  readonly onOpenSidebar?: (() => void) | undefined;
  readonly isSidebarOpen?: boolean | undefined;
  readonly openSidebarLabel?: string | undefined;
  readonly skipToContentLabel?: string | undefined;
  readonly mainId?: string | undefined;
  readonly floatingSlot?: ReactNode | undefined;
  readonly sidebarClassName?: string | undefined;
  readonly headerClassName?: string | undefined;
  readonly mainClassName?: string | undefined;
  readonly contentClassName?: string | undefined;
  readonly children: ReactNode;
}

export const AdminLayout = ({
  sidebar,
  mobileSidebar,
  headerStart,
  headerCenter,
  headerEnd,
  onOpenSidebar,
  isSidebarOpen = false,
  openSidebarLabel = 'Mở menu',
  skipToContentLabel = 'Bỏ qua đến nội dung chính',
  mainId = 'admin-main-content',
  floatingSlot,
  sidebarClassName,
  headerClassName,
  mainClassName,
  contentClassName,
  className,
  children,
  ...restProps
}: IAdminLayoutProps): JSX.Element => {
  const hasSidebar = hasVisibleNode(sidebar);
  const hasMobileSidebar = hasVisibleNode(mobileSidebar);
  const hasHeaderStart = hasVisibleNode(headerStart);
  const hasHeaderCenter = hasVisibleNode(headerCenter);
  const hasHeaderEnd = hasVisibleNode(headerEnd);
  const hasOpenSidebarHandler = onOpenSidebar !== undefined;
  const hasHeader = hasOpenSidebarHandler || hasHeaderStart || hasHeaderCenter || hasHeaderEnd;
  const hasFloatingSlot = hasVisibleNode(floatingSlot);

  return (
    <div
      data-slot="admin-layout"
      className={cn(
        'relative flex min-h-screen bg-cream text-ink md:h-dvh md:overflow-hidden print:block print:h-auto print:overflow-visible dark:bg-boxdark-2 dark:text-bodydark1',
        className,
      )}
      {...restProps}
    >
      <a
        href={`#${mainId}`}
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-navy-950 focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-white focus:shadow-mu-md focus:outline-2 focus:outline-offset-2 focus:outline-brand"
      >
        {skipToContentLabel}
      </a>

      {hasSidebar ? (
        <aside
          data-slot="admin-sidebar"
          className={cn(
            'hidden border-r border-stroke bg-navy-950 text-bodydark1 lg:flex lg:h-full lg:w-60 lg:shrink-0 lg:flex-col lg:overflow-y-auto dark:border-strokedark',
            sidebarClassName,
          )}
        >
          {sidebar}
        </aside>
      ) : null}

      {hasMobileSidebar ? <div data-slot="admin-mobile-sidebar">{mobileSidebar}</div> : null}

      <div data-slot="admin-body" className="flex min-w-0 flex-1 flex-col overflow-x-hidden md:min-h-0">
        {hasHeader ? (
          <header
            data-slot="admin-header"
            className={cn(
              'sticky top-0 z-30 flex min-h-14 shrink-0 items-center justify-between gap-3 border-b border-admin-line bg-surface/95 px-4 backdrop-blur-sm sm:px-6 dark:border-strokedark dark:bg-boxdark/95',
              headerClassName,
            )}
          >
            <div className="flex min-w-0 items-center gap-3">
              {hasOpenSidebarHandler ? (
                <IconButton
                  variant="ghost"
                  size="md"
                  aria-label={openSidebarLabel}
                  aria-expanded={isSidebarOpen}
                  onClick={onOpenSidebar}
                  className="lg:hidden"
                >
                  <Icon name="menu" size={20} />
                </IconButton>
              ) : null}
              {hasHeaderStart ? (
                <div data-slot="admin-header-start" className="flex min-w-0 items-center gap-2">
                  {headerStart}
                </div>
              ) : null}
            </div>

            {hasHeaderCenter ? (
              <div
                data-slot="admin-header-center"
                className="hidden min-w-0 flex-1 items-center justify-center md:flex"
              >
                {headerCenter}
              </div>
            ) : null}

            {hasHeaderEnd ? (
              <div data-slot="admin-header-end" className="flex shrink-0 items-center gap-2 sm:gap-3">
                {headerEnd}
              </div>
            ) : null}
          </header>
        ) : null}

        <main
          id={mainId}
          tabIndex={-1}
          className={cn(
            // Positioned, so that hidden inputs scroll with the page instead of making the document longer.
            'relative min-w-0 flex-1 focus:outline-none md:min-h-0 md:overflow-y-auto md:has-[[data-fitted]]:overflow-hidden print:overflow-visible',
            mainClassName,
          )}
        >
          <div
            data-slot="admin-content"
            className={cn(
              'mx-auto w-full max-w-[1680px] p-4 sm:p-5 lg:px-6 lg:py-5 md:has-[[data-fitted]]:h-full md:has-[[data-fitted]]:py-3',
              contentClassName,
            )}
          >
            {children}
          </div>
        </main>
      </div>

      {hasFloatingSlot ? <div data-slot="admin-floating">{floatingSlot}</div> : null}
    </div>
  );
};
