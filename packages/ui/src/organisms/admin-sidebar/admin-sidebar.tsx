'use client';

import { type JSX, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Divider } from '../../atoms/divider';
import { Icon, type IconName } from '../../atoms/icon';
import { IconButton } from '../../atoms/icon-button';
import { cn } from '../../lib/cn';
import { normalizeSearchText } from '../../lib/search-text';

const DARK_FOCUS_RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-glow';

const NAV_ITEM_BASE_CLASS = cn(
  'flex min-h-11 w-full items-center gap-2.5 rounded-control px-2.5 py-1.5 text-left text-[13px] font-medium transition-colors duration-150 ease-mu',
  DARK_FOCUS_RING,
);

const NAV_ITEM_ACTIVE_CLASS = 'bg-navy-900 text-cream shadow-[inset_2px_0_0_var(--color-gold)]';
const NAV_ITEM_INACTIVE_CLASS = 'text-bodydark1/85 hover:bg-navy-900/60 hover:text-white';

const NAV_CHILD_BASE_CLASS = cn(
  'relative flex min-h-11 w-full items-center justify-between gap-2 rounded-control px-2.5 py-1 text-[13px] transition-colors duration-150 ease-mu',
  DARK_FOCUS_RING,
);

const NAV_CHILD_ACTIVE_CLASS =
  'bg-navy-900 font-medium text-cream before:absolute before:top-1/2 before:-left-[15px] before:h-1.5 before:w-1.5 before:-translate-y-1/2 before:rounded-full before:bg-gold';

const NAV_CHILD_INACTIVE_CLASS = 'text-navy-300 hover:bg-navy-900/60 hover:text-white';

export interface IAdminNavItem {
  readonly key: string;
  readonly label: string;
  readonly href: string;
  readonly iconName?: IconName | undefined;
  readonly badge?: ReactNode | undefined;
  readonly isActive?: boolean | undefined;
  readonly children?: readonly IAdminNavItem[] | undefined;
}

export interface IAdminNavGroup {
  readonly key: string;
  readonly title: string;
  readonly items: readonly IAdminNavItem[];
}

export interface IAdminSidebarLinkProps {
  readonly href: string;
  readonly className: string;
  readonly children: ReactNode;
  readonly ariaCurrent?: 'page' | undefined;
  readonly onClick?: (() => void) | undefined;
  readonly item: IAdminNavItem;
}

export interface IAdminSidebarProps {
  readonly brand?: ReactNode | undefined;
  readonly brandCaption?: ReactNode | undefined;
  readonly groups: readonly IAdminNavGroup[];
  readonly footerSlot?: ReactNode | undefined;
  readonly isOpen?: boolean | undefined;
  readonly onOpenChange?: ((isOpen: boolean) => void) | undefined;
  readonly closeLabel?: string | undefined;
  readonly navigationLabel?: string | undefined;
  /** With it, the menu starts with a field that finds a page by its name. */
  readonly searchPlaceholder?: string | undefined;
  readonly emptySearchMessage?: string | undefined;
  readonly renderLink?: ((props: IAdminSidebarLinkProps) => ReactNode) | undefined;
  readonly className?: string | undefined;
}

interface IAdminNavRowProps {
  readonly item: IAdminNavItem;
  readonly onNavigate: () => void;
  readonly renderLink?: ((props: IAdminSidebarLinkProps) => ReactNode) | undefined;
}

/** The pages whose name, or the name of whose list, has these words. They stand alone, without their list. */
const findInMenu = (groups: readonly IAdminNavGroup[], text: string): readonly IAdminNavGroup[] => {
  const wanted = normalizeSearchText(text);
  if (wanted === '') return groups;
  const isFound = (label: string): boolean => normalizeSearchText(label).includes(wanted);
  return groups
    .map((group) => ({
      ...group,
      items: group.items.flatMap((item) => {
        const { children = [] } = item;
        if (children.length === 0) return isFound(item.label) ? [item] : [];
        return children
          .filter(({ label }) => isFound(item.label) || isFound(label))
          .map((child) => ({ ...child, iconName: item.iconName }));
      }),
    }))
    .filter(({ items }) => items.length > 0);
};

const renderSidebarAnchor = (
  props: IAdminSidebarLinkProps,
  renderLink?: (linkProps: IAdminSidebarLinkProps) => ReactNode,
): ReactNode => {
  if (renderLink !== undefined) {
    return renderLink(props);
  }

  return (
    <a href={props.href} className={props.className} aria-current={props.ariaCurrent} onClick={props.onClick}>
      {props.children}
    </a>
  );
};

const AdminNavRow = ({ item, onNavigate, renderLink }: IAdminNavRowProps): JSX.Element => {
  const submenuId = useId();
  const children = item.children;
  const hasChildren = children !== undefined && children.length > 0;
  const hasActiveChild = hasChildren && children.some((child) => child.isActive === true);
  const isItemActive = item.isActive === true || hasActiveChild;
  const [isExpanded, setIsExpanded] = useState(isItemActive);

  useEffect(() => {
    if (hasActiveChild) {
      setIsExpanded(true);
    }
  }, [hasActiveChild]);

  const itemClassName = cn(NAV_ITEM_BASE_CLASS, isItemActive ? NAV_ITEM_ACTIVE_CLASS : NAV_ITEM_INACTIVE_CLASS);

  if (hasChildren) {
    return (
      <li>
        <button
          type="button"
          className={itemClassName}
          aria-expanded={isExpanded}
          aria-controls={submenuId}
          onClick={() => {
            setIsExpanded((isPrevOpen) => !isPrevOpen);
          }}
        >
          {item.iconName !== undefined ? <Icon name={item.iconName} size={18} className="shrink-0" /> : null}
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          {item.badge !== undefined ? <span className="shrink-0">{item.badge}</span> : null}
          <Icon
            name="chevron-down"
            size={16}
            className={cn(
              'shrink-0 text-navy-300 transition-transform duration-150 ease-mu',
              isExpanded ? 'rotate-180' : 'rotate-0',
            )}
          />
        </button>

        <ul
          id={submenuId}
          hidden={!isExpanded}
          className="mt-1 ml-5 flex flex-col gap-0.5 border-l border-white/10 pl-3"
        >
          {children.map((child) => {
            const isChildActive = child.isActive === true;
            const childClassName = cn(
              NAV_CHILD_BASE_CLASS,
              isChildActive ? NAV_CHILD_ACTIVE_CLASS : NAV_CHILD_INACTIVE_CLASS,
            );

            return (
              <li key={child.key}>
                {renderSidebarAnchor(
                  {
                    href: child.href,
                    className: childClassName,
                    ariaCurrent: isChildActive ? 'page' : undefined,
                    onClick: onNavigate,
                    item: child,
                    children: (
                      <>
                        <span className="min-w-0 flex-1 truncate">{child.label}</span>
                        {child.badge !== undefined ? <span className="shrink-0">{child.badge}</span> : null}
                      </>
                    ),
                  },
                  renderLink,
                )}
              </li>
            );
          })}
        </ul>
      </li>
    );
  }

  return (
    <li>
      {renderSidebarAnchor(
        {
          href: item.href,
          className: itemClassName,
          ariaCurrent: isItemActive ? 'page' : undefined,
          onClick: onNavigate,
          item,
          children: (
            <>
              {item.iconName !== undefined ? <Icon name={item.iconName} size={18} className="shrink-0" /> : null}
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {item.badge !== undefined ? <span className="shrink-0">{item.badge}</span> : null}
            </>
          ),
        },
        renderLink,
      )}
    </li>
  );
};

export const AdminSidebar = ({
  brand,
  brandCaption,
  groups,
  footerSlot,
  isOpen = false,
  onOpenChange,
  closeLabel = 'Đóng menu',
  navigationLabel = 'Menu quản trị',
  searchPlaceholder,
  emptySearchMessage = 'Không có trang nào tên như vậy.',
  renderLink,
  className,
}: IAdminSidebarProps): JSX.Element => {
  const [searchText, setSearchText] = useState('');
  const handleClose = (): void => {
    setSearchText('');
    onOpenChange?.(false);
  };
  const shownGroups = findInMenu(groups, searchText);

  // The menu is longer than the window, and the page may have been opened by an address.
  const menu = useRef<HTMLDivElement>(null);
  const activeHref = groups
    .flatMap(({ items }) => items.flatMap((item) => [item, ...(item.children ?? [])]))
    .find((item) => item.isActive === true)?.href;
  useEffect(() => {
    const [area, link] = [menu.current, menu.current?.querySelector('[aria-current="page"]')];
    if (!area || !link) return;
    const [seen, row] = [area.getBoundingClientRect(), link.getBoundingClientRect()];
    if (row.top < seen.top || row.bottom > seen.bottom) area.scrollTop += row.top - seen.top - seen.height / 2;
  }, [activeHref]);

  useEffect(() => {
    if (!isOpen || onOpenChange === undefined) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onOpenChange(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onOpenChange]);

  const hasBrandHeader = brand !== undefined || brandCaption !== undefined || onOpenChange !== undefined;

  return (
    <>
      {isOpen && onOpenChange !== undefined ? (
        <div
          aria-hidden="true"
          data-slot="admin-sidebar-backdrop"
          onClick={handleClose}
          className="fixed inset-0 z-40 bg-navy-950/70 backdrop-blur-xs lg:hidden"
        />
      ) : null}

      <aside
        data-open={isOpen ? 'true' : 'false'}
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex h-dvh w-68 shrink-0 flex-col border-r border-white/10 bg-navy-950 text-bodydark1 transition-transform duration-200 ease-mu lg:static lg:z-auto lg:h-auto lg:translate-x-0',
          isOpen ? 'translate-x-0 shadow-mu-md' : '-translate-x-full',
          className,
        )}
      >
        {hasBrandHeader ? (
          <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
            <div className="min-w-0">
              {brand !== undefined ? <div className="text-white">{brand}</div> : null}
              {brandCaption !== undefined ? (
                <p className="mt-1 truncate text-xs text-navy-300">{brandCaption}</p>
              ) : null}
            </div>

            {onOpenChange !== undefined ? (
              <IconButton
                variant="ghost"
                shape="circle"
                aria-label={closeLabel}
                onClick={handleClose}
                className={cn('text-bodydark1 hover:bg-white/10 hover:text-white lg:hidden', DARK_FOCUS_RING)}
              >
                <Icon name="close" size={20} />
              </IconButton>
            ) : null}
          </div>
        ) : null}

        {searchPlaceholder !== undefined ? (
          <label className="mx-3 mt-3 flex items-center gap-2 rounded-control border border-white/15 px-3 text-navy-300 focus-within:border-brand-glow">
            <Icon name="search" size={16} className="shrink-0" />
            <span className="sr-only">{searchPlaceholder}</span>
            <input
              type="search"
              value={searchText}
              placeholder={searchPlaceholder}
              onChange={(event) => {
                setSearchText(event.target.value);
              }}
              className="min-h-9 w-full min-w-0 bg-transparent text-sm text-white outline-none placeholder:text-navy-300"
            />
          </label>
        ) : null}

        <div ref={menu} className="flex-1 overflow-y-auto overscroll-contain px-3 py-3">
          <nav aria-label={navigationLabel} className="flex flex-col gap-4">
            {shownGroups.length === 0 ? <p className="px-3 text-sm text-navy-300">{emptySearchMessage}</p> : null}
            {shownGroups.map((group) => (
              <section key={group.key} aria-label={group.title} className="flex flex-col gap-1">
                <h2 className="px-3 text-[11px] font-semibold tracking-wider text-navy-300/80 uppercase">
                  {group.title}
                </h2>
                <ul className="flex flex-col gap-px">
                  {group.items.map((item) => (
                    <AdminNavRow key={item.key} item={item} onNavigate={handleClose} renderLink={renderLink} />
                  ))}
                </ul>
              </section>
            ))}
          </nav>
        </div>

        {footerSlot !== undefined ? (
          <div className="px-3 pb-4">
            <Divider className="mb-3 bg-white/10" />
            {footerSlot}
          </div>
        ) : null}
      </aside>
    </>
  );
};
