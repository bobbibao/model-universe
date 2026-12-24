import { type ComponentPropsWithRef, type JSX, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

const hasVisibleNode = (node: ReactNode): boolean =>
  node !== undefined && node !== null && node !== false && node !== '';

export interface IStoreLayoutProps extends Omit<ComponentPropsWithRef<'div'>, 'children'> {
  readonly announcementBar?: ReactNode | undefined;
  readonly header?: ReactNode | undefined;
  readonly children: ReactNode;
  readonly footer?: ReactNode | undefined;
  readonly mobileNav?: ReactNode | undefined;
  readonly floatingSlot?: ReactNode | undefined;
  readonly skipToContentLabel?: string | undefined;
  readonly mainId?: string | undefined;
  readonly mainClassName?: string | undefined;
}

export const StoreLayout = ({
  announcementBar,
  header,
  children,
  footer,
  mobileNav,
  floatingSlot,
  skipToContentLabel = 'Bỏ qua đến nội dung chính',
  mainId = 'main-content',
  mainClassName,
  className,
  ...restProps
}: IStoreLayoutProps): JSX.Element => {
  const hasAnnouncementBar = hasVisibleNode(announcementBar);
  const hasHeader = hasVisibleNode(header);
  const hasFooter = hasVisibleNode(footer);
  const hasMobileNav = hasVisibleNode(mobileNav);
  const hasFloatingSlot = hasVisibleNode(floatingSlot);

  return (
    <div
      data-slot="store-layout"
      className={cn('flex min-h-screen flex-col bg-paper text-ink', hasMobileNav ? 'pb-20 lg:pb-0' : '', className)}
      {...restProps}
    >
      <a
        href={`#${mainId}`}
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-navy-950 focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-white focus:shadow-mu-md focus:outline-2 focus:outline-offset-2 focus:outline-brand"
      >
        {skipToContentLabel}
      </a>

      {hasAnnouncementBar ? <div data-slot="store-announcement-bar">{announcementBar}</div> : null}

      {hasHeader ? <div data-slot="store-header">{header}</div> : null}

      <main id={mainId} tabIndex={-1} className={cn('min-w-0 flex-1 focus:outline-none', mainClassName)}>
        {children}
      </main>

      {hasFooter ? <div data-slot="store-footer">{footer}</div> : null}

      {hasMobileNav ? (
        <div
          data-slot="store-mobile-nav"
          className="fixed inset-x-0 bottom-0 z-40 border-t border-ivory-line bg-surface/95 shadow-mu-md backdrop-blur-sm lg:hidden"
        >
          {mobileNav}
        </div>
      ) : null}

      {hasFloatingSlot ? <div data-slot="store-floating">{floatingSlot}</div> : null}
    </div>
  );
};
