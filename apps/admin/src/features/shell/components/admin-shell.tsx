import {
  AdminLayout,
  AdminSidebar,
  Button,
  cn,
  CommandMenu,
  EASE_MU,
  Icon,
  type IAdminSidebarLinkProps,
  type IconName,
  ToastProvider,
  useLocalStorage,
  wantsStillness,
} from '@mu/ui';
import { useLayoutEffect, useRef, useState } from 'react';
import {
  Link,
  Navigate,
  NavigationType,
  Outlet,
  useLoaderData,
  useLocation,
  useNavigate,
  useNavigation,
  useNavigationType,
} from 'react-router';
import { applyAppearance } from '../../appearance/utils/appearance';
import { signInPath } from '../../session/utils/return-path';
import { areasOf, type IAdminSession } from '../../session/utils/session';
import { AccountMenu } from './account-menu';
import { AlertBell } from './alert-bell';
import { useMenuGlide } from '../hooks/use-menu-glide';
import { HEADER_BUTTON } from '../utils/header-button';
import { ColorModeButton } from './color-mode-button';
import { InboxLink } from './inbox-link';
import { MobileMenu } from './mobile-menu';
import { isMenuSavedNarrow, MENU_KEY } from '../utils/menu-width';
import {
  APPEARANCE_PAGE,
  destinationsOf,
  findDestination,
  homeOf,
  isInAiArea,
  menuOf,
  otherMenuOf,
} from '../utils/navigation';

const LOGO = (
  <span className="flex size-10 items-center justify-center rounded-[14px] bg-night-raised">
    <img src={`${import.meta.env.BASE_URL}icon-48.png`} alt="" width={26} height={26} className="rounded-md" />
  </span>
);
const BRAND = <span className="font-wordmark text-base font-semibold">Model Universe</span>;

/**
 * The first page of the shop. With its slash at the end it is not the address that leads to the admin site on a host of
 * its own, and the proxy there sends it on to the shop.
 */
const SHOP_PATH = '/vi/';

interface IFootLinkProps {
  readonly to: string;
  readonly label: string;
  readonly iconName: IconName;
  readonly iconClassName?: string;
  readonly isOpen?: boolean;
  readonly onClick: () => void;
}

const FOOT_LINK =
  'flex min-h-11 items-center gap-2.5 rounded-[14px] px-[15px] text-[0.8125rem] font-medium whitespace-nowrap transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mist';
const FOOT_LINK_AT_REST = 'text-night-ink/85 hover:bg-night-raised hover:text-night-ink';

const FootLink = ({ to, label, iconName, iconClassName, isOpen = false, onClick }: IFootLinkProps) => (
  <Link
    to={to}
    onClick={onClick}
    aria-current={isOpen ? 'page' : undefined}
    className={cn(FOOT_LINK, isOpen ? 'bg-mist text-mist-ink dark:bg-mist-deep' : FOOT_LINK_AT_REST)}
    title={label}
  >
    <Icon name={iconName} size={18} className={cn('shrink-0', iconClassName)} />
    <span className="transition-opacity duration-150 ease-mu group-data-[collapsed=true]/menu:opacity-0">{label}</span>
  </Link>
);

const renderLink = ({ href, className, ariaCurrent, title, onClick, children }: IAdminSidebarLinkProps) => (
  <Link to={href} title={title} className={className} aria-current={ariaCurrent} onClick={onClick}>
    {children}
  </Link>
);

/** The frame of every page; without a session, the way to the sign-in and back. */
export const AdminShell = () => {
  const session = useLoaderData<IAdminSession | null>();
  const { pathname, search } = useLocation();
  if (!session) return <Navigate to={signInPath(`${pathname}${search}`)} replace />;
  return (
    // Below the buttons of a page and above the foot of a list or the save bar of a form.
    <ToastProvider viewportLabel="Thông báo" viewportClassName="top-auto bottom-20 sm:top-auto sm:bottom-20">
      <Workspace session={session} />
    </ToastProvider>
  );
};

/** Another page comes out of the ground instead of standing there from one moment to the next. */
const usePageFade = (pathname: string): void => {
  const shownPath = useRef(pathname);
  useLayoutEffect(() => {
    if (shownPath.current === pathname) return;
    shownPath.current = pathname;
    const main = document.getElementById('admin-main-content');
    // Only the opacity moves: a bar that is fixed in a page must not leave its place.
    if (!main || typeof main.animate !== 'function' || wantsStillness()) return;
    main.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: EASE_MU });
  }, [pathname]);
};

const Workspace = ({ session }: { readonly session: IAdminSession }) => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isMenuNarrow, setIsMenuNarrow] = useLocalStorage(MENU_KEY, isMenuSavedNarrow());
  const navigation = useNavigation();
  const isLoading = navigation.state === 'loading';
  const previousPath = useRef(pathname);
  const navigationType = useNavigationType();
  usePageFade(pathname);
  useMenuGlide(isMenuNarrow);
  useLayoutEffect(applyAppearance, []);

  useLayoutEffect(() => {
    const isDrillingDown = pathname.startsWith(`${previousPath.current}/`);
    previousPath.current = pathname;
    if (!isDrillingDown || navigationType === NavigationType.Pop) return;
    // The document scrolls on mobile, the workspace on larger screens.
    document.documentElement.scrollTop = 0;
    const main = document.getElementById('admin-main-content');
    if (main) main.scrollTop = 0;
  }, [navigationType, pathname]);

  const current = findDestination(pathname);
  const title = current?.label ?? 'Không gian quản trị';
  const isAdmin = session.role === 'ADMIN';
  const isInAi = isInAiArea(pathname);
  // The mark in the menu goes to the page somebody chose at once, and the page follows when it has its figures.
  const wanted = (current && navigation.location && findDestination(navigation.location.pathname)) ?? current;
  const areas = areasOf(session);
  const closeMenu = (): void => {
    setIsMenuOpen(false);
  };
  const menuProps = {
    brandLogo: LOGO,
    brand: BRAND,
    brandCaption: isInAi ? 'Vận hành AI' : 'Không gian quản trị',
    groups: menuOf(session, wanted?.path),
    searchOnlyGroups: otherMenuOf(session, wanted?.path),
    navigationLabel: 'Điều hướng nhân viên',
    searchPlaceholder: 'Tìm chức năng…',
    footerSlot: (
      <div className="flex flex-col gap-0.5">
        {/* From the shop to the area of the AI, and back. */}
        {areas.length > 1 ? (
          <FootLink
            to={isInAi ? homeOf(session) : '/ai'}
            label={isInAi ? 'Về quản trị cửa hàng' : 'Vận hành AI'}
            iconName={isInAi ? 'arrow' : 'spark'}
            {...(isInAi && { iconClassName: 'rotate-180' })}
            onClick={closeMenu}
          />
        ) : null}
        <FootLink
          to={APPEARANCE_PAGE.path}
          label={APPEARANCE_PAGE.label}
          iconName="settings"
          isOpen={pathname === APPEARANCE_PAGE.path}
          onClick={closeMenu}
        />
        {/* On a phone the bar above the page has no room for it. */}
        <a href={SHOP_PATH} target="_blank" rel="noreferrer" className={cn(FOOT_LINK, FOOT_LINK_AT_REST, 'sm:hidden')}>
          <Icon name="store" size={18} className="shrink-0" />
          Về cửa hàng
        </a>
      </div>
    ),
    renderLink,
  };

  return (
    <AdminLayout
      skipToContentLabel="Chuyển đến nội dung"
      openSidebarLabel="Mở điều hướng"
      isSidebarOpen={isMenuOpen}
      onOpenSidebar={() => {
        setIsMenuOpen(true);
      }}
      // From a wide window on, the menu and the page lie together on one soft sheet.
      className="bg-mist lg:bg-mist-bright lg:p-3 lg:before:absolute lg:before:inset-3 lg:before:rounded-[38px] lg:before:bg-mist dark:bg-mist dark:lg:bg-night"
      sidebarClassName={cn(
        // The button on the edge stands half outside.
        'relative my-3 ml-3 animate-arrive rounded-mist border-r-0 bg-night [--from-x:-7rem] [--from-y:0rem] lg:h-auto lg:overflow-visible',
        isMenuNarrow ? 'lg:w-[72px]' : 'lg:w-62',
      )}
      sidebar={
        <AdminSidebar
          {...menuProps}
          isCollapsed={isMenuNarrow}
          onCollapsedChange={setIsMenuNarrow}
          className="lg:h-full lg:w-full lg:rounded-mist"
        />
      }
      mobileSidebar={
        isMenuOpen ? (
          <MobileMenu>
            <AdminSidebar {...menuProps} isOpen onOpenChange={setIsMenuOpen} className="lg:hidden" />
          </MobileMenu>
        ) : null
      }
      headerClassName="min-h-16 animate-arrive [--from-y:-4rem] [animation-delay:60ms] border-b-0 bg-mist px-3 backdrop-blur-none sm:px-6 lg:bg-transparent dark:bg-mist dark:lg:bg-transparent"
      headerStart={
        <strong
          key={title}
          className="hidden animate-word truncate text-xl font-semibold tracking-tight text-mist-ink sm:block"
        >
          {title}
        </strong>
      }
      headerEnd={
        <>
          <CommandMenu
            items={[...destinationsOf(session), { ...APPEARANCE_PAGE, keywords: [] }].map(
              ({ path, label, group, keywords }) => ({ key: path, label, group, keywords }),
            )}
            onSelectItem={({ key }) => void navigate(key)}
            triggerClassName="border-mist-line bg-mist-bright text-mist-muted hover:border-mist-steel hover:bg-mist-bright hover:text-mist-ink max-xl:px-3 max-xl:[&>kbd]:hidden max-xl:[&>span]:sr-only xl:min-w-56 xl:[&>kbd]:ml-auto dark:border-mist-line dark:bg-mist-bright"
            labels={{
              triggerLabel: 'Tìm nhanh trang',
              dialogTitle: 'Tìm nhanh trang',
              searchPlaceholder: 'Tên trang, hoặc viết tắt như dh, freeship…',
              emptyMessage: 'Không tìm thấy trang. Hãy thử từ khóa khác.',
              formatResultCount: (count) => `${count} trang`,
            }}
          />
          {isAdmin && !isInAi ? (
            <Button asChild variant="ghost" size="sm" className={cn(HEADER_BUTTON, 'max-md:hidden')}>
              <Link to="/ai/copilot">
                <Icon name="spark" size={16} />
                Hỏi trợ lý AI
              </Link>
            </Button>
          ) : null}
          {areas.includes('ai') ? <InboxLink /> : null}
          {areas.includes('shop') ? <AlertBell session={session} /> : null}
          <Button asChild variant="ghost" size="sm" className={cn(HEADER_BUTTON, 'max-sm:hidden max-xl:px-2.5')}>
            <a href={SHOP_PATH} target="_blank" rel="noreferrer" title="Mở cửa hàng ở thẻ mới">
              <Icon name="store" size={18} />
              <span className="max-xl:sr-only">Về cửa hàng</span>
            </a>
          </Button>
          <ColorModeButton />
          <span aria-hidden="true" className="hidden h-7 w-px bg-mist-line sm:block" />
          <AccountMenu session={session} />
        </>
      }
    >
      <title>{`${title} | Model Universe`}</title>
      {isLoading ? (
        <div
          role="progressbar"
          aria-label="Đang mở trang"
          className="pointer-events-none fixed inset-x-0 top-0 z-60 h-[3px] overflow-hidden"
        >
          <span className="block h-full w-1/3 animate-page-progress rounded-full bg-lead" />
        </div>
      ) : null}
      <Outlet context={session} />
    </AdminLayout>
  );
};
