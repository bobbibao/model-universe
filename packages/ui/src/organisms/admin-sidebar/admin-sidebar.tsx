'use client';

import { type CSSProperties, type JSX, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Divider } from '../../atoms/divider';
import { Icon, type IconName } from '../../atoms/icon';
import { IconButton } from '../../atoms/icon-button';
import { useSlidingMark } from '../../hooks/use-sliding-mark';
import { cn } from '../../lib/cn';
import { findByText } from '../../lib/search-match';

const DARK_FOCUS_RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mist';

/** Icons keep their place when the menu narrows; only the words leave, and come back one row after the other. */
const WORDS_CLASS =
  'transition-[opacity,translate] delay-[calc(var(--row,0)*18ms)] duration-250 ease-mu group-data-[collapsed=true]/menu:-translate-x-2 group-data-[collapsed=true]/menu:opacity-0 group-data-[collapsed=true]/menu:delay-0 group-data-[collapsed=true]/menu:duration-150';

const ENTRY_MS = 1600;
/** Only while the menu itself is new: a search brings rows back at once. */
const ROW_ENTRY_CLASS =
  'group-data-[new=true]/menu:animate-pop group-data-[new=true]/menu:[animation-delay:calc(260ms+var(--row)*38ms)]';

const NAV_ITEM_BASE_CLASS = cn(
  'relative flex min-h-11 w-full items-center gap-2.5 rounded-[14px] px-[15px] py-1.5 text-left text-[0.8125rem] font-medium whitespace-nowrap transition-colors duration-200 ease-mu',
  DARK_FOCUS_RING,
);

/** The light ground under the open page is one for the whole menu, and slides from page to page. */
const NAV_ITEM_ACTIVE_CLASS = 'text-mist-ink';
/** Around the open page, which has the light ground. */
const NAV_ITEM_PARENT_CLASS = 'bg-night-raised/70 text-night-ink';
const NAV_ITEM_INACTIVE_CLASS = 'text-night-ink/85 hover:bg-night-raised hover:text-night-ink';

const NAV_CHILD_BASE_CLASS = cn(
  'relative flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-3 py-1 text-[0.8125rem] whitespace-nowrap transition-colors duration-200 ease-mu',
  DARK_FOCUS_RING,
);

const NAV_CHILD_ACTIVE_CLASS = 'font-medium text-mist-ink';

const NAV_CHILD_INACTIVE_CLASS = 'text-night-muted hover:bg-night-raised hover:text-night-ink';

export interface IAdminNavItem {
  readonly key: string;
  readonly label: string;
  readonly href: string;
  readonly iconName?: IconName | undefined;
  /** Other words people look for it with. */
  readonly keywords?: readonly string[] | undefined;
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
  /** The name of the page while the menu shows only its icon. */
  readonly title?: string | undefined;
  readonly onClick?: (() => void) | undefined;
  readonly item: IAdminNavItem;
}

export interface IAdminSidebarProps {
  /** The mark that stays when the menu is narrow. */
  readonly brandLogo?: ReactNode | undefined;
  readonly brand?: ReactNode | undefined;
  readonly brandCaption?: ReactNode | undefined;
  readonly groups: readonly IAdminNavGroup[];
  /** Pages of another area: not in the menu, but found by the search. */
  readonly searchOnlyGroups?: readonly IAdminNavGroup[] | undefined;
  readonly footerSlot?: ReactNode | undefined;
  readonly isOpen?: boolean | undefined;
  readonly onOpenChange?: ((isOpen: boolean) => void) | undefined;
  readonly closeLabel?: string | undefined;
  readonly navigationLabel?: string | undefined;
  /** With it, the menu starts with a field that finds a page by its name. */
  readonly searchPlaceholder?: string | undefined;
  readonly emptySearchMessage?: string | undefined;
  /** From `lg` on: a narrow rail of icons. Whoever places the menu gives the rail its width. */
  readonly isCollapsed?: boolean | undefined;
  /** With it, a button on the edge of the menu narrows and widens it. */
  readonly onCollapsedChange?: ((isCollapsed: boolean) => void) | undefined;
  readonly collapseLabel?: string | undefined;
  readonly expandLabel?: string | undefined;
  readonly renderLink?: ((props: IAdminSidebarLinkProps) => ReactNode) | undefined;
  readonly className?: string | undefined;
}

interface IAdminNavRowProps {
  readonly item: IAdminNavItem;
  /** Its place in the whole menu. */
  readonly row: number;
  readonly isCollapsed: boolean;
  /** The page that is open, wherever it is in the menu. */
  readonly activeHref: string | undefined;
  readonly onWiden: () => void;
  readonly onNavigate: () => void;
  readonly renderLink?: ((props: IAdminSidebarLinkProps) => ReactNode) | undefined;
}

interface IFoundPage {
  readonly page: IAdminNavItem;
  readonly group: IAdminNavGroup;
  /** The list it is in. */
  readonly list: IAdminNavItem | null;
}

/** The pages that somebody looks for by their name or the name of their list. They stand alone, without their list. */
const findInMenu = (groups: readonly IAdminNavGroup[], text: string): readonly IAdminNavGroup[] => {
  const pages = groups.flatMap((group) =>
    group.items.flatMap((item): readonly IFoundPage[] =>
      item.children?.length
        ? item.children.map((page) => ({ page: { ...page, iconName: item.iconName }, group, list: item }))
        : [{ page: item, group, list: null }],
    ),
  );
  const found = findByText(pages, text, ({ page, list }) => [
    page.label,
    ...(page.keywords ?? []),
    ...(list ? [list.label] : []),
  ]);
  return groups
    .map((group) => ({ ...group, items: found.filter((match) => match.group === group).map(({ page }) => page) }))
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
    <a
      href={props.href}
      title={props.title}
      className={props.className}
      aria-current={props.ariaCurrent}
      onClick={props.onClick}
    >
      {props.children}
    </a>
  );
};

const AdminNavRow = ({
  item,
  row,
  isCollapsed,
  activeHref,
  onWiden,
  onNavigate,
  renderLink,
}: IAdminNavRowProps): JSX.Element => {
  const submenuId = useId();
  const children = item.children;
  const hasChildren = children !== undefined && children.length > 0;
  const hasActiveChild = hasChildren && children.some((child) => child.isActive === true);
  const isItemActive = item.isActive === true || hasActiveChild;
  const [isUnfolded, setIsExpanded] = useState(isItemActive);
  // A rail of icons has no room for a list; its button opens the menu and the list together.
  const isExpanded = isUnfolded && !isCollapsed;
  // A list that is open from the start stands there at once; only one that was folded opens softly.
  const [hasFolded, setHasFolded] = useState(!isExpanded);
  if (!isExpanded && !hasFolded) setHasFolded(true);

  // Another page opens its own list and folds the one somebody came from, so that the menu stays short.
  useEffect(() => {
    setIsExpanded(hasActiveChild);
  }, [activeHref, hasActiveChild]);

  const shownTitle = isCollapsed ? item.label : undefined;
  const rowStyle = { '--row': row } as CSSProperties;
  const isParentOnly = hasChildren && isItemActive && !isCollapsed;
  const itemClassName = cn(
    NAV_ITEM_BASE_CLASS,
    isParentOnly ? NAV_ITEM_PARENT_CLASS : isItemActive ? NAV_ITEM_ACTIVE_CLASS : NAV_ITEM_INACTIVE_CLASS,
  );

  if (hasChildren) {
    return (
      <li style={rowStyle} className={ROW_ENTRY_CLASS} data-marked={isItemActive && !isParentOnly}>
        <button
          type="button"
          title={shownTitle}
          className={itemClassName}
          aria-expanded={isExpanded}
          aria-controls={submenuId}
          onClick={() => {
            setIsExpanded(isCollapsed || !isUnfolded);
            if (isCollapsed) onWiden();
          }}
        >
          {item.iconName !== undefined ? <Icon name={item.iconName} size={18} className="shrink-0" /> : null}
          <span className={cn('min-w-0 flex-1 truncate', WORDS_CLASS)}>{item.label}</span>
          {item.badge !== undefined ? <span className={cn('shrink-0', WORDS_CLASS)}>{item.badge}</span> : null}
          <Icon
            name="chevron-down"
            size={16}
            className={cn(
              'shrink-0 opacity-70 transition duration-200 ease-mu group-data-[collapsed=true]/menu:opacity-0',
              isExpanded ? 'rotate-180' : 'rotate-0',
            )}
          />
        </button>

        <ul
          id={submenuId}
          hidden={!isExpanded}
          data-soft={hasFolded}
          className="opens-softly ml-[23px] flex flex-col gap-0.5 border-l border-night-line pl-2.5 [&[hidden]]:hidden"
        >
          {children.map((child) => {
            const isChildActive = child.isActive === true;
            const childClassName = cn(
              NAV_CHILD_BASE_CLASS,
              isChildActive ? NAV_CHILD_ACTIVE_CLASS : NAV_CHILD_INACTIVE_CLASS,
            );

            return (
              <li key={child.key} data-marked={isChildActive}>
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
    <li style={rowStyle} className={ROW_ENTRY_CLASS} data-marked={isItemActive}>
      {renderSidebarAnchor(
        {
          href: item.href,
          className: itemClassName,
          title: shownTitle,
          ariaCurrent: isItemActive ? 'page' : undefined,
          onClick: onNavigate,
          item,
          children: (
            <>
              {item.iconName !== undefined ? <Icon name={item.iconName} size={18} className="shrink-0" /> : null}
              <span className={cn('min-w-0 flex-1 truncate', WORDS_CLASS)}>{item.label}</span>
              {item.badge !== undefined ? <span className={cn('shrink-0', WORDS_CLASS)}>{item.badge}</span> : null}
            </>
          ),
        },
        renderLink,
      )}
    </li>
  );
};

export const AdminSidebar = ({
  brandLogo,
  brand,
  brandCaption,
  groups,
  searchOnlyGroups = [],
  footerSlot,
  isOpen = false,
  onOpenChange,
  closeLabel = 'Đóng menu',
  navigationLabel = 'Menu quản trị',
  searchPlaceholder,
  emptySearchMessage = 'Không có trang nào tên như vậy.',
  isCollapsed = false,
  onCollapsedChange,
  collapseLabel = 'Thu gọn menu',
  expandLabel = 'Mở rộng menu',
  renderLink,
  className,
}: IAdminSidebarProps): JSX.Element => {
  const [searchText, setSearchText] = useState('');
  const [isNew, setIsNew] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsNew(false);
    }, ENTRY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, []);
  const handleClose = (): void => {
    setSearchText('');
    onOpenChange?.(false);
  };
  const isSearching = !isCollapsed && searchText.trim() !== '';
  const shownGroups = isSearching ? findInMenu([...groups, ...searchOnlyGroups], searchText) : groups;
  const searchField = useRef<HTMLInputElement>(null);
  const isSearchWanted = useRef(false);
  const handleWiden = (): void => {
    onCollapsedChange?.(false);
  };
  useEffect(() => {
    if (isCollapsed || !isSearchWanted.current) return;
    isSearchWanted.current = false;
    searchField.current?.focus();
  }, [isCollapsed]);

  const firstRowOf = (groupIndex: number): number =>
    shownGroups.slice(0, groupIndex).reduce((sum, { items }) => sum + items.length, 0);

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

  const { area, mark } = useSlidingMark<HTMLElement>(`${activeHref ?? ''} ${String(isCollapsed)} ${searchText}`);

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

  const hasBrandHeader =
    brandLogo !== undefined || brand !== undefined || brandCaption !== undefined || onOpenChange !== undefined;

  return (
    <>
      {isOpen && onOpenChange !== undefined ? (
        <div
          aria-hidden="true"
          data-slot="admin-sidebar-backdrop"
          onClick={handleClose}
          className="fixed inset-0 z-40 bg-night/60 lg:hidden"
        />
      ) : null}

      <aside
        data-open={isOpen ? 'true' : 'false'}
        data-collapsed={isCollapsed ? 'true' : 'false'}
        data-new={isNew ? 'true' : 'false'}
        className={cn(
          'group/menu fixed inset-y-0 left-0 z-50 flex h-dvh w-68 shrink-0 flex-col bg-night text-night-ink transition-transform duration-200 ease-mu lg:relative lg:inset-auto lg:z-auto lg:h-auto lg:translate-x-0',
          isOpen ? 'translate-x-0 shadow-mu-md' : '-translate-x-full',
          className,
        )}
      >
        {onCollapsedChange !== undefined ? (
          <button
            type="button"
            aria-label={isCollapsed ? expandLabel : collapseLabel}
            title={isCollapsed ? expandLabel : collapseLabel}
            aria-expanded={!isCollapsed}
            onClick={() => {
              onCollapsedChange(!isCollapsed);
            }}
            className="absolute top-11 -right-4 z-10 hidden size-8 cursor-pointer items-center justify-center rounded-full border border-mist-line bg-mist-bright text-mist-ink shadow-mu-md transition duration-200 ease-mu after:absolute after:-inset-1.5 hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mist-ink lg:flex"
          >
            <Icon
              name="chevron-left"
              size={16}
              strokeWidth={2.25}
              className={cn('transition-transform duration-300 ease-mu', isCollapsed && 'rotate-180')}
            />
          </button>
        ) : null}

        {hasBrandHeader ? (
          <div className="flex items-center justify-between gap-3 overflow-hidden px-4 pt-4 pb-2">
            <div className="flex min-w-0 items-center gap-3">
              {brandLogo !== undefined ? <div className="shrink-0">{brandLogo}</div> : null}
              <div className={cn('min-w-0 whitespace-nowrap', WORDS_CLASS)}>
                {brand !== undefined ? <div className="text-night-ink">{brand}</div> : null}
                {brandCaption !== undefined ? (
                  <p className="truncate text-xs text-night-muted">{brandCaption}</p>
                ) : null}
              </div>
            </div>

            {onOpenChange !== undefined ? (
              <IconButton
                variant="ghost"
                shape="circle"
                aria-label={closeLabel}
                onClick={handleClose}
                className={cn('text-night-ink hover:bg-night-raised hover:text-night-ink lg:hidden', DARK_FOCUS_RING)}
              >
                <Icon name="close" size={20} />
              </IconButton>
            ) : null}
          </div>
        ) : null}

        {searchPlaceholder !== undefined && isCollapsed ? (
          <button
            type="button"
            aria-label={searchPlaceholder}
            title={searchPlaceholder}
            onClick={() => {
              isSearchWanted.current = true;
              handleWiden();
            }}
            className={cn(
              'mx-3 mt-2 flex min-h-11 cursor-pointer items-center justify-center rounded-[14px] bg-night-raised text-night-muted transition-colors hover:text-night-ink',
              DARK_FOCUS_RING,
            )}
          >
            <Icon name="search" size={16} className="shrink-0" />
          </button>
        ) : null}
        {searchPlaceholder !== undefined && !isCollapsed ? (
          <label className="mx-3 mt-2 flex min-h-11 items-center gap-2.5 overflow-hidden rounded-[14px] border border-transparent bg-night-raised px-4 text-night-muted transition-colors focus-within:border-night-muted">
            <Icon name="search" size={16} className="shrink-0" />
            <span className="sr-only">{searchPlaceholder}</span>
            <input
              ref={searchField}
              type="search"
              value={searchText}
              placeholder={searchPlaceholder}
              onChange={(event) => {
                setSearchText(event.target.value);
              }}
              className="min-h-9 w-full min-w-0 bg-transparent text-[0.8125rem] text-night-ink outline-none placeholder:text-night-muted"
            />
          </label>
        ) : null}

        <div ref={menu} className="no-scrollbar flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-3 py-3">
          <nav ref={area} aria-label={navigationLabel} className="relative flex flex-col gap-4">
            <span
              ref={mark}
              aria-hidden="true"
              className="absolute rounded-[14px] bg-mist opacity-0 dark:bg-mist-deep"
            />
            {shownGroups.length === 0 ? <p className="px-3 text-sm text-night-muted">{emptySearchMessage}</p> : null}
            {shownGroups.map((group, groupIndex) => (
              <section key={group.key} aria-label={group.title} className="flex flex-col gap-1">
                <h2 className="relative flex h-6 items-center px-[15px] text-[0.6875rem] font-medium tracking-wider whitespace-nowrap text-night-muted uppercase after:absolute after:inset-x-3 after:top-1/2 after:h-px after:bg-night-line after:opacity-0 after:transition-opacity after:duration-200 group-data-[collapsed=true]/menu:after:opacity-100">
                  <span className={WORDS_CLASS}>{group.title}</span>
                </h2>
                <ul className="flex flex-col gap-px">
                  {group.items.map((item, index) => (
                    <AdminNavRow
                      key={item.key}
                      item={item}
                      row={firstRowOf(groupIndex) + index}
                      isCollapsed={isCollapsed}
                      activeHref={activeHref}
                      onWiden={handleWiden}
                      onNavigate={handleClose}
                      renderLink={renderLink}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </nav>
        </div>

        {footerSlot !== undefined ? (
          <div className="overflow-hidden px-3 pb-3">
            <Divider className="mb-3 bg-night-line" />
            {footerSlot}
          </div>
        ) : null}
      </aside>
    </>
  );
};
