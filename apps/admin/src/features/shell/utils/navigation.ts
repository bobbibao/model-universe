import type { IAdminNavGroup, IAdminNavItem, IconName } from '@mu/ui';
import type { IAdminSession, StaffRole } from '../../session/utils/session';

type NavAccess = StaffRole | Pick<IAdminSession, 'role' | 'isOwner' | 'scopes'>;

interface IDestination {
  readonly path: string;
  readonly label: string;
  /** Staff handle orders and prepare products; the rest is the admin's. The server decides again on every call. */
  readonly isForStaff?: boolean;
  /** Additional scope an admin needs to open this page. */
  readonly requiredScope?: 'finance' | 'compliance';
  /** Where one of its records opens, when that is not below its own address. */
  readonly recordsPath?: string;
}

interface INavigationItem extends IDestination {
  readonly iconName: IconName;
  /** An item with pages only opens the list of them. */
  readonly pages?: readonly IDestination[];
}

interface INavigationGroup {
  readonly key: string;
  readonly title: string;
  readonly items: readonly INavigationItem[];
}

/** The pages of the admin site at the addresses they have today, below `/admin`. */
const NAVIGATION: readonly INavigationGroup[] = [
  {
    key: 'overview',
    title: 'Tổng quan',
    items: [
      { path: '/dashboard', label: 'Bảng điều hành', iconName: 'dashboard', isForStaff: true },
      { path: '/analytics', label: 'Thống kê & báo cáo', iconName: 'trend' },
      {
        path: '/finance',
        label: 'Chi phí & đối soát',
        iconName: 'receipt',
        pages: [
          { path: '/finance', label: 'Chi phí & đối soát' },
          { path: '/finance/refunds', label: 'Hoàn tiền', requiredScope: 'finance' },
        ],
      },
    ],
  },
  {
    key: 'operations',
    title: 'Vận hành',
    items: [
      {
        path: '/products',
        label: 'Mô hình và tồn kho',
        iconName: 'box',
        pages: [
          { path: '/products', label: 'Danh mục mô hình', isForStaff: true },
          { path: '/products/report', label: 'Phân tích tồn kho' },
          { path: '/products/conditions', label: 'Tình trạng sản phẩm' },
          { path: '/categories', label: 'Nhóm sản phẩm' },
          { path: '/stock', label: 'Nhập kho', isForStaff: true },
          { path: '/coupons', label: 'Mã ưu đãi' },
        ],
      },
      {
        path: '/orders',
        label: 'Đơn hàng và hỗ trợ',
        iconName: 'orders',
        pages: [
          { path: '/orders', label: 'Đơn hàng', isForStaff: true },
          { path: '/returns', label: 'Hỗ trợ mô hình', isForStaff: true },
        ],
      },
      {
        path: '/customers',
        label: 'Khách hàng và liên hệ',
        iconName: 'users',
        pages: [
          { path: '/customers', label: 'Khách hàng' },
          { path: '/contacts', label: 'Tin nhắn liên hệ', isForStaff: true },
        ],
      },
      { path: '/loyalty', label: 'Thành viên', iconName: 'crown' },
      { path: '/reservations', label: 'Giữ hàng', iconName: 'calendar', isForStaff: true },
      { path: '/buyback', label: 'Thẩm định thu mua', iconName: 'exchange' },
      { path: '/pawn', label: 'Lưu giữ cầm cố', iconName: 'shield' },
      { path: '/partners', label: 'Đối tác', iconName: 'users' },
      { path: '/partner-listings', label: 'Hàng của đối tác', iconName: 'package' },
      { path: '/suppliers', label: 'Nhà cung cấp', iconName: 'truck' },
      { path: '/commerce/policies', label: 'Chính sách nghiệp vụ', iconName: 'book' },
      {
        path: '/pricing',
        label: 'Định giá và voucher',
        iconName: 'percent',
        pages: [
          { path: '/pricing', label: 'Tính giá và thử voucher' },
          { path: '/pricing/approvals', label: 'Duyệt giá và giá vốn' },
          { path: '/pricing/reconciliation', label: 'Đối soát khuyến mãi' },
        ],
      },
      { path: '/sales', label: 'Sự kiện sale', iconName: 'ticket' },
      {
        path: '/alerts',
        label: 'Cảnh báo và nhật ký',
        iconName: 'bell',
        pages: [
          { path: '/alerts', label: 'Cảnh báo vận hành' },
          { path: '/incidents', label: 'Sự cố kỹ thuật' },
          { path: '/audit', label: 'Nhật ký thao tác' },
        ],
      },
      {
        path: '/shipping',
        label: 'Giao hàng',
        iconName: 'truck',
        pages: [
          { path: '/shipping/print', label: 'In phiếu giao hàng', isForStaff: true },
          { path: '/shipping', label: 'Cài đặt giao hàng' },
        ],
      },
    ],
  },
  {
    key: 'marketing',
    title: 'Tiếp thị',
    items: [
      { path: '/marketing', label: 'Chiến dịch của nhân viên', iconName: 'megaphone' },
      { path: '/recommendations', label: 'Gợi ý thông minh', iconName: 'spark' },
    ],
  },
  {
    key: 'agent',
    title: 'Vận hành AI',
    items: [
      {
        path: '/agent/inbox',
        label: 'Phê duyệt và công việc',
        iconName: 'spark',
        pages: [
          { path: '/agent/inbox', label: 'Hộp phê duyệt', recordsPath: '/agent/threads' },
          { path: '/agent/copilot', label: 'Trợ lý AI' },
          { path: '/agent/tasks', label: 'Công việc' },
          { path: '/agent/activity', label: 'Hoạt động' },
        ],
      },
      {
        path: '/agent/growth',
        label: 'Tăng trưởng và hiệu quả',
        iconName: 'chart',
        pages: [
          { path: '/agent/growth', label: 'Kết quả tăng trưởng' },
          { path: '/agent/campaigns', label: 'Chiến dịch' },
          { path: '/agent/market', label: 'Dữ liệu thị trường' },
          { path: '/agent/impact', label: 'Hiệu quả cải tiến' },
        ],
      },
      {
        path: '/agent/knowledge',
        label: 'Tri thức và quản trị',
        iconName: 'book',
        pages: [
          { path: '/agent/knowledge', label: 'Tri thức' },
          { path: '/agent/audit', label: 'Nhật ký kiểm toán' },
          { path: '/agent/assistant', label: 'Trợ lý khách hàng' },
          { path: '/agent/settings', label: 'Cài đặt' },
        ],
      },
    ],
  },
];

const mayOpen = (access: NavAccess, { isForStaff = false, requiredScope }: IDestination): boolean => {
  if (typeof access === 'string') return access === 'ADMIN' || isForStaff;
  if (access.role !== 'ADMIN') return isForStaff;
  return requiredScope === undefined || access.isOwner || access.scopes.includes(requiredScope);
};

/** The first page of the day: orders for staff. */
export const homeOf = (role: StaffRole): string => (role === 'STAFF' ? '/orders' : '/dashboard');

export interface IListedDestination {
  readonly path: string;
  readonly label: string;
  readonly group: string;
  readonly recordsPath?: string | undefined;
}

/** Every page this person may open, in the order of the menu. */
export const destinationsOf = (access: NavAccess): readonly IListedDestination[] =>
  NAVIGATION.flatMap(({ title, items }) =>
    items
      .flatMap((item): readonly IDestination[] => item.pages ?? [item])
      .filter((destination) => mayOpen(access, destination))
      .map(({ path, label, recordsPath }) => ({ path, label, group: title, recordsPath })),
  );

const DESTINATIONS = destinationsOf('ADMIN');

/** The page an address belongs to: `/orders/12` is part of the orders. */
export const findDestination = (pathname: string): IListedDestination | undefined =>
  DESTINATIONS.filter(({ path, recordsPath }) =>
    [path, recordsPath].some(
      (start) => start !== undefined && (pathname === start || pathname.startsWith(`${start}/`)),
    ),
  ).reduce<IListedDestination | undefined>(
    (longest, next) => (longest && longest.path.length >= next.path.length ? longest : next),
    undefined,
  );

export const mayOpenPath = (access: NavAccess, path: string): boolean =>
  destinationsOf(access).some((destination) => destination.path === path);

/** The menu of this person; `currentPath` is the page they are on. */
export const menuOf = (access: NavAccess, currentPath: string | undefined): readonly IAdminNavGroup[] => {
  const toLink = ({ path, label }: IDestination) => ({
    key: path,
    label,
    href: path,
    isActive: path === currentPath,
  });
  return NAVIGATION.map(({ key, title, items }) => ({
    key,
    title,
    items: items.flatMap((item): readonly IAdminNavItem[] => {
      const { iconName, label, path } = item;
      if (!item.pages) return mayOpen(access, item) ? [{ ...toLink(item), iconName }] : [];
      const children = item.pages.filter((page) => mayOpen(access, page)).map(toLink);
      return children.length > 0 ? [{ key: `${path}-pages`, label, href: path, iconName, children }] : [];
    }),
  })).filter(({ items }) => items.length > 0);
};
