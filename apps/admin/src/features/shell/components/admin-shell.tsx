import { AdminLayout, AdminSidebar, CommandMenu, type IAdminSidebarLinkProps, ToastProvider } from '@mu/ui';
import { useState } from 'react';
import { Link, Navigate, Outlet, useLoaderData, useLocation, useNavigate } from 'react-router';
import { signInPath } from '../../session/utils/return-path';
import type { IAdminSession } from '../../session/utils/session';
import { AccountMenu } from './account-menu';
import { AlertBell } from './alert-bell';
import { ColorModeButton } from './color-mode-button';
import { InboxLink } from './inbox-link';
import { MobileMenu } from './mobile-menu';
import { destinationsOf, findDestination, menuOf } from '../utils/navigation';

const BRAND = <span className="font-wordmark text-base font-semibold tracking-[0.14em] uppercase">Model Universe</span>;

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
    <ToastProvider viewportLabel="Thông báo">
      <Workspace session={session} />
    </ToastProvider>
  );
};

const Workspace = ({ session }: { readonly session: IAdminSession }) => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const current = findDestination(pathname);
  const title = current?.label ?? 'Không gian quản trị';
  const menuProps = {
    brand: BRAND,
    brandCaption: 'Không gian quản trị',
    groups: menuOf(session.role, current?.path),
    navigationLabel: 'Điều hướng nhân viên',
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
            items={destinationsOf(session.role).map(({ path, label, group }) => ({ key: path, label, group }))}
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
          {session.role === 'ADMIN' ? <InboxLink /> : null}
          <AlertBell isAdmin={session.role === 'ADMIN'} />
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
