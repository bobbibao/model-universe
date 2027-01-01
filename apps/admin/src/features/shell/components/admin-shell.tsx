import {
  AdminLayout,
  AdminSidebar,
  Button,
  CommandMenu,
  Icon,
  type IAdminSidebarLinkProps,
  ToastProvider,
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
  useNavigationType,
} from 'react-router';
import { signInPath } from '../../session/utils/return-path';
import { areasOf, type IAdminSession } from '../../session/utils/session';
import { AccountMenu } from './account-menu';
import { AlertBell } from './alert-bell';
import { ColorModeButton } from './color-mode-button';
import { InboxLink } from './inbox-link';
import { MobileMenu } from './mobile-menu';
import { destinationsOf, findDestination, homeOf, isInAiArea, menuOf } from '../utils/navigation';

const BRAND = (
  <span className="flex items-center gap-2 font-wordmark text-base font-semibold">
    <img src={`${import.meta.env.BASE_URL}icon-48.png`} alt="" width={28} height={28} className="rounded-control" />
    Model Universe
  </span>
);

/** From the shop to the area of the AI, and back. */
const AreaLink = ({ isInAi, home, onClick }: { isInAi: boolean; home: string; onClick: () => void }) => (
  <Link
    to={isInAi ? home : '/ai'}
    onClick={onClick}
    className="flex min-h-11 items-center gap-2.5 rounded-control border border-white/15 px-2.5 text-[13px] font-medium text-cream hover:bg-navy-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-glow"
  >
    <Icon
      name={isInAi ? 'arrow' : 'spark'}
      size={18}
      className={isInAi ? 'shrink-0 rotate-180' : 'shrink-0 text-gold'}
    />
    {isInAi ? 'Về quản trị cửa hàng' : 'Vận hành AI'}
  </Link>
);

const renderLink = ({ href, className, ariaCurrent, onClick, children }: IAdminSidebarLinkProps) => (
  <Link to={href} className={className} aria-current={ariaCurrent} onClick={onClick}>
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

const Workspace = ({ session }: { readonly session: IAdminSession }) => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const previousPath = useRef(pathname);
  const navigation = useNavigationType();

  useLayoutEffect(() => {
    const isDrillingDown = pathname.startsWith(`${previousPath.current}/`);
    previousPath.current = pathname;
    if (!isDrillingDown || navigation === NavigationType.Pop) return;
    // The document scrolls on mobile, the workspace on larger screens.
    document.documentElement.scrollTop = 0;
    const main = document.getElementById('admin-main-content');
    if (main) main.scrollTop = 0;
  }, [navigation, pathname]);

  const current = findDestination(pathname);
  const title = current?.label ?? 'Không gian quản trị';
  const isAdmin = session.role === 'ADMIN';
  const isInAi = isInAiArea(pathname);
  const areas = areasOf(session);
  const menuProps = {
    brand: BRAND,
    brandCaption: isInAi ? 'Vận hành AI' : 'Không gian quản trị',
    groups: menuOf(session, current?.path),
    navigationLabel: 'Điều hướng nhân viên',
    searchPlaceholder: 'Tìm chức năng…',
    footerSlot:
      areas.length > 1 ? (
        <AreaLink
          isInAi={isInAi}
          home={homeOf(session)}
          onClick={() => {
            setIsMenuOpen(false);
          }}
        />
      ) : undefined,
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
      sidebar={<AdminSidebar {...menuProps} className="lg:h-full lg:w-full lg:border-r-0" />}
      mobileSidebar={
        isMenuOpen ? (
          <MobileMenu>
            <AdminSidebar {...menuProps} isOpen onOpenChange={setIsMenuOpen} className="lg:hidden" />
          </MobileMenu>
        ) : null
      }
      headerClassName="px-3 sm:px-6"
      headerStart={<strong className="hidden truncate font-semibold text-ink sm:block dark:text-white">{title}</strong>}
      headerEnd={
        <>
          <CommandMenu
            items={destinationsOf(session).map(({ path, label, group }) => ({ key: path, label, group }))}
            onSelectItem={({ key }) => void navigate(key)}
            triggerClassName="max-sm:px-3 max-sm:[&>span]:sr-only"
            labels={{
              triggerLabel: 'Tìm nhanh trang',
              dialogTitle: 'Tìm nhanh trang',
              searchPlaceholder: 'Tìm sản phẩm, đơn hàng, phê duyệt…',
              emptyMessage: 'Không tìm thấy trang. Hãy thử từ khóa khác.',
              formatResultCount: (count) => `${count} trang`,
            }}
          />
          {isAdmin && !isInAi ? (
            <Button asChild variant="secondary" size="sm" className="max-md:hidden">
              <Link to="/ai/copilot">
                <Icon name="spark" size={16} />
                Hỏi trợ lý AI
              </Link>
            </Button>
          ) : null}
          {areas.includes('ai') ? <InboxLink /> : null}
          {areas.includes('shop') ? <AlertBell isAdmin={isAdmin} /> : null}
          <ColorModeButton />
          <AccountMenu session={session} />
        </>
      }
    >
      <title>{`${title} | Model Universe`}</title>
      <Outlet context={session} />
    </AdminLayout>
  );
};
