'use client';

import { Dialog as DialogPrimitive } from 'radix-ui';
import { type JSX, type ReactNode, useState } from 'react';
import { Badge } from '../../atoms/badge';
import { Divider } from '../../atoms/divider';
import { Icon } from '../../atoms/icon';
import { IconButton } from '../../atoms/icon-button';
import { cn } from '../../lib/cn';

const DARK_FOCUS_RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-glow';

const DESKTOP_NAV_LINK_CLASS = cn(
  'relative inline-flex min-h-11 items-center gap-2 rounded-control px-3 py-2 text-sm font-medium transition-colors duration-150 ease-mu',
  'after:pointer-events-none after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-gold after:transition-transform after:duration-150 after:ease-mu',
  DARK_FOCUS_RING,
);

const MOBILE_NAV_LINK_CLASS = cn(
  'flex min-h-11 w-full items-center justify-between gap-3 rounded-control px-3.5 py-2.5 text-base font-medium transition-colors duration-150 ease-mu',
  DARK_FOCUS_RING,
);

const CART_TRIGGER_CLASS = cn(
  'relative inline-flex h-11 w-11 min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full text-cream transition-colors duration-150 ease-mu hover:bg-white/10 hover:text-white',
  DARK_FOCUS_RING,
);

export interface ISiteNavItem {
  readonly key: string;
  readonly label: ReactNode;
  readonly href: string;
  readonly isActive?: boolean | undefined;
  readonly badge?: ReactNode | undefined;
}

export interface ISiteHeaderLinkProps {
  readonly href: string;
  readonly className: string;
  readonly children: ReactNode;
  readonly ariaCurrent?: 'page' | undefined;
  readonly ariaLabel?: string | undefined;
  readonly onClick?: (() => void) | undefined;
  readonly item?: ISiteNavItem | undefined;
}

export interface ISiteHeaderProps {
  readonly brand: ReactNode;
  readonly navItems: readonly ISiteNavItem[];
  readonly searchSlot?: ReactNode | undefined;
  /** Hidden on a phone, where `compactActionsSlot` stands. */
  readonly actionsSlot?: ReactNode | undefined;
  readonly compactActionsSlot?: ReactNode | undefined;
  readonly mobileFooterSlot?: ReactNode | undefined;
  readonly cartCount?: number | undefined;
  readonly cartHref?: string | undefined;
  readonly onCartClick?: (() => void) | undefined;
  readonly cartLabel?: string | undefined;
  readonly navLabel?: string | undefined;
  readonly mobileNavLabel?: string | undefined;
  readonly menuLabel?: string | undefined;
  readonly closeMenuLabel?: string | undefined;
  readonly mobileMenuTitle?: string | undefined;
  readonly isMobileMenuOpen?: boolean | undefined;
  readonly onMobileMenuOpenChange?: ((isOpen: boolean) => void) | undefined;
  readonly renderLink?: ((props: ISiteHeaderLinkProps) => ReactNode) | undefined;
  readonly className?: string | undefined;
}

const formatCartCount = (count: number): string => (count > 99 ? '99+' : String(count));

export const SiteHeader = ({
  brand,
  navItems,
  searchSlot,
  actionsSlot,
  compactActionsSlot,
  mobileFooterSlot,
  cartCount,
  cartHref,
  onCartClick,
  cartLabel = 'Giỏ hàng',
  navLabel = 'Menu chính',
  mobileNavLabel = 'Điều hướng di động',
  menuLabel = 'Mở menu',
  closeMenuLabel = 'Đóng menu',
  mobileMenuTitle = 'Menu',
  isMobileMenuOpen,
  onMobileMenuOpenChange,
  renderLink,
  className,
}: ISiteHeaderProps): JSX.Element => {
  const isControlled = isMobileMenuOpen !== undefined;
  const [isUncontrolledOpen, setIsUncontrolledOpen] = useState(false);
  const isMenuOpen = isControlled ? isMobileMenuOpen : isUncontrolledOpen;

  const handleMenuOpenChange = (isNextOpen: boolean): void => {
    if (!isControlled) {
      setIsUncontrolledOpen(isNextOpen);
    }
    onMobileMenuOpenChange?.(isNextOpen);
  };

  const renderAnchor = ({
    href,
    className: linkClassName,
    children,
    ariaCurrent,
    ariaLabel,
    onClick,
    item,
  }: ISiteHeaderLinkProps): ReactNode => {
    if (renderLink !== undefined) {
      return renderLink({
        href,
        className: linkClassName,
        children,
        ariaCurrent,
        ariaLabel,
        onClick,
        item,
      });
    }

    return (
      <a href={href} className={linkClassName} aria-current={ariaCurrent} aria-label={ariaLabel} onClick={onClick}>
        {children}
      </a>
    );
  };

  const hasCartTrigger = cartCount !== undefined || cartHref !== undefined || onCartClick !== undefined;
  const hasCartBadge = cartCount !== undefined && cartCount > 0;
  const resolvedCartAriaLabel = hasCartBadge ? `${cartLabel} (${cartCount})` : cartLabel;

  const cartVisual = (
    <>
      <Icon name="bag" size={20} />
      {hasCartBadge ? (
        <Badge
          tone="gold"
          appearance="solid"
          size="sm"
          className="pointer-events-none absolute -top-0.5 -right-0.5 min-w-5 justify-center px-1.5 py-0 text-[11px] leading-4"
        >
          {formatCartCount(cartCount)}
        </Badge>
      ) : null}
    </>
  );

  return (
    <header
      className={cn('sticky top-0 z-40 border-b border-white/10 bg-navy-950/95 text-cream backdrop-blur-md', className)}
    >
      <div className="mu-wrap flex min-h-16 items-center justify-between gap-3 sm:gap-5">
        <div className="flex shrink-0 items-center">{brand}</div>

        <nav aria-label={navLabel} className="hidden items-center gap-1 lg:flex">
          {navItems.map((item) => {
            const isItemActive = item.isActive === true;
            const linkClassName = cn(
              DESKTOP_NAV_LINK_CLASS,
              isItemActive
                ? 'text-white after:scale-x-100'
                : 'text-navy-300 hover:bg-white/5 hover:text-white after:scale-x-0 hover:after:scale-x-100',
            );

            return (
              <div key={item.key} className="inline-flex items-center">
                {renderAnchor({
                  href: item.href,
                  className: linkClassName,
                  ariaCurrent: isItemActive ? 'page' : undefined,
                  item,
                  children: (
                    <>
                      <span>{item.label}</span>
                      {item.badge !== undefined ? item.badge : null}
                    </>
                  ),
                })}
              </div>
            );
          })}
        </nav>

        {searchSlot !== undefined ? (
          <div className="hidden min-w-0 max-w-sm flex-1 items-center md:flex">{searchSlot}</div>
        ) : null}

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          {actionsSlot !== undefined ? <div className="hidden items-center gap-1.5 sm:flex">{actionsSlot}</div> : null}
          {compactActionsSlot !== undefined ? (
            <div className="flex items-center sm:hidden">{compactActionsSlot}</div>
          ) : null}

          {hasCartTrigger ? (
            cartHref !== undefined ? (
              renderAnchor({
                href: cartHref,
                className: CART_TRIGGER_CLASS,
                ariaLabel: resolvedCartAriaLabel,
                onClick: onCartClick,
                children: cartVisual,
              })
            ) : (
              <IconButton
                variant="ghost"
                shape="circle"
                aria-label={resolvedCartAriaLabel}
                onClick={onCartClick}
                className={CART_TRIGGER_CLASS}
              >
                {cartVisual}
              </IconButton>
            )
          ) : null}

          <DialogPrimitive.Root open={isMenuOpen} onOpenChange={handleMenuOpenChange}>
            <DialogPrimitive.Trigger asChild>
              <IconButton
                variant="ghost"
                shape="circle"
                aria-label={menuLabel}
                className={cn('text-cream hover:bg-white/10 hover:text-white lg:hidden', DARK_FOCUS_RING)}
              >
                <Icon name="menu" size={20} />
              </IconButton>
            </DialogPrimitive.Trigger>

            <DialogPrimitive.Portal>
              <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-navy-950/70 backdrop-blur-xs" />
              <DialogPrimitive.Content className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xs flex-col border-l border-white/10 bg-navy-950 text-cream shadow-mu-md outline-none">
                <div className="flex min-h-16 items-center justify-between gap-3 px-4 py-3">
                  <DialogPrimitive.Title className="text-base font-semibold text-white">
                    {mobileMenuTitle}
                  </DialogPrimitive.Title>
                  <DialogPrimitive.Close asChild>
                    <IconButton
                      variant="ghost"
                      shape="circle"
                      aria-label={closeMenuLabel}
                      className={cn('text-cream hover:bg-white/10 hover:text-white', DARK_FOCUS_RING)}
                    >
                      <Icon name="close" size={20} />
                    </IconButton>
                  </DialogPrimitive.Close>
                </div>

                <DialogPrimitive.Description className="sr-only">{mobileNavLabel}</DialogPrimitive.Description>

                <Divider className="bg-white/10" />

                <div className="flex flex-1 flex-col overflow-y-auto px-3 py-4">
                  <nav aria-label={mobileNavLabel} className="flex flex-col gap-1">
                    {navItems.map((item) => {
                      const isItemActive = item.isActive === true;
                      const mobileLinkClassName = cn(
                        MOBILE_NAV_LINK_CLASS,
                        isItemActive
                          ? 'bg-navy-900 text-white shadow-[inset_2px_0_0_var(--color-gold)]'
                          : 'text-cream/90 hover:bg-navy-900/60 hover:text-white',
                      );

                      return (
                        <div key={item.key}>
                          {renderAnchor({
                            href: item.href,
                            className: mobileLinkClassName,
                            ariaCurrent: isItemActive ? 'page' : undefined,
                            onClick: () => {
                              handleMenuOpenChange(false);
                            },
                            item,
                            children: (
                              <>
                                <span className="flex items-center gap-2">
                                  <span>{item.label}</span>
                                  {item.badge !== undefined ? item.badge : null}
                                </span>
                                <Icon name="arrow" size={16} className="text-navy-300" />
                              </>
                            ),
                          })}
                        </div>
                      );
                    })}
                  </nav>

                  {mobileFooterSlot !== undefined ? (
                    <div className="mt-auto pt-4">
                      <Divider className="mb-4 bg-white/10" />
                      {mobileFooterSlot}
                    </div>
                  ) : null}
                </div>
              </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
          </DialogPrimitive.Root>
        </div>
      </div>
    </header>
  );
};
