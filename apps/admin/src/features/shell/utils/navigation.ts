import type { IAdminNavGroup, IAdminNavItem, IconName } from '@mu/ui';
import { areasOf, type IAdminSession, partRightsOf, type StaffRole, type WorkArea } from '../../session/utils/session';

type NavAccess = StaffRole | Pick<IAdminSession, 'role' | 'isOwner' | 'scopes'>;

interface IDestination {
  readonly path: string;
  readonly label: string;
  /**
   * Staff of the shop handle orders and prepare products, those of the AI follow its work; the rest is the admin's.
   * The server decides again on every call.
   */
  readonly isForStaff?: boolean;
  /** Additional scope an admin needs to open this page. */
  readonly requiredScope?: 'finance' | 'compliance';
  /** Of no concern to any admin but the owner. */
  readonly isForOwner?: boolean;
  /** Other words people look for it with; abbreviations of the label are found by themselves. */
  readonly keywords?: readonly string[];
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

/**
 * The pages of the admin site at the addresses they have today, below `/admin`. One row for each kind of work, so that
 * the whole menu is in sight at once; what belongs to it lies behind it.
 */
const NAVIGATION: readonly INavigationGroup[] = [
  {
    key: 'overview',
    title: 'Tổng quan',
    items: [
      { path: '/dashboard', label: 'Bảng điều hành', iconName: 'dashboard', isForStaff: true },
      { path: '/analytics', label: 'Thống kê & báo cáo', iconName: 'trend' },
    ],
  },
  {
    key: 'operations',
    title: 'Cửa hàng',
    items: [
      {
        path: '/orders',
        label: 'Đơn hàng',
        iconName: 'orders',
        pages: [
          { path: '/orders', label: 'Đơn hàng', keywords: ['order', 'vận đơn'], isForStaff: true },
          { path: '/reservations', label: 'Giữ hàng', keywords: ['đặt cọc', 'cọc'], isForStaff: true },
          {
            path: '/returns',
            label: 'Hỗ trợ mô hình',
            keywords: ['đổi trả', 'trả hàng', 'bảo hành'],
            isForStaff: true,
          },
          { path: '/shipping/print', label: 'In phiếu giao hàng', keywords: ['in tem', 'vận đơn'], isForStaff: true },
          { path: '/shipping', label: 'Cài đặt giao hàng', keywords: ['ship', 'phí vận chuyển'] },
        ],
      },
      {
        path: '/products',
        label: 'Mô hình và kho',
        iconName: 'box',
        pages: [
          { path: '/products', label: 'Danh mục mô hình', keywords: ['sản phẩm', 'gundam'], isForStaff: true },
          { path: '/stock', label: 'Nhập kho', isForStaff: true },
          { path: '/products/report', label: 'Phân tích tồn kho', keywords: ['tồn kho', 'hết hàng'] },
          { path: '/categories', label: 'Nhóm sản phẩm' },
          { path: '/products/conditions', label: 'Tình trạng sản phẩm', keywords: ['2hand'] },
          { path: '/suppliers', label: 'Nhà cung cấp' },
        ],
      },
      {
        path: '/parts',
        label: 'Đồ lẻ',
        iconName: 'package',
        pages: [
          { path: '/parts', label: 'Danh sách đồ lẻ', isForStaff: true },
          { path: '/parts/categories', label: 'Danh mục đồ lẻ' },
          { path: '/parts/models', label: 'Mô hình tương thích', isForStaff: true },
          { path: '/parts/stock', label: 'Nhập xuất đồ lẻ', isForStaff: true },
        ],
      },
      {
        path: '/customers',
        label: 'Khách hàng',
        iconName: 'users',
        pages: [
          { path: '/customers', label: 'Khách hàng' },
          { path: '/contacts', label: 'Tin nhắn liên hệ', keywords: ['khách nhắn'], isForStaff: true },
          { path: '/loyalty', label: 'Điểm và quà', keywords: ['tích điểm', 'đổi điểm'] },
          { path: '/loyalty/wheel', label: 'Vòng quay may mắn' },
        ],
      },
      {
        path: '/partners',
        label: 'Ký gửi, thu mua, cầm cố',
        iconName: 'exchange',
        pages: [
          { path: '/partners', label: 'Đối tác', keywords: ['ký gửi', 'người bán'] },
          { path: '/partner-listings', label: 'Hàng của đối tác' },
          { path: '/buyback', label: 'Thẩm định thu mua', keywords: ['thu cũ đổi mới', 'trade'] },
          { path: '/pawn', label: 'Lưu giữ cầm cố' },
        ],
      },
    ],
  },
  {
    key: 'business',
    title: 'Kinh doanh',
    items: [
      {
        path: '/pricing',
        label: 'Giá và ưu đãi',
        iconName: 'percent',
        pages: [
          { path: '/coupons', label: 'Mã ưu đãi', keywords: ['mã giảm giá', 'voucher', 'coupon'] },
          { path: '/free-shipping', label: 'Miễn phí vận chuyển', keywords: ['freeship', 'phí ship'] },
          { path: '/sales', label: 'Sự kiện sale', keywords: ['khuyến mãi', 'giảm giá'] },
          { path: '/gifts', label: 'Quà tặng kèm' },
          { path: '/pricing', label: 'Tính giá và thử mã ưu đãi' },
          { path: '/pricing/approvals', label: 'Duyệt giá và giá vốn' },
          { path: '/pricing/reconciliation', label: 'Đối soát khuyến mãi' },
        ],
      },
      {
        path: '/marketing',
        label: 'Tiếp thị',
        iconName: 'megaphone',
        pages: [
          { path: '/marketing', label: 'Chiến dịch của nhân viên' },
          { path: '/recommendations', label: 'Gợi ý thông minh' },
        ],
      },
      {
        path: '/finance',
        label: 'Tài chính',
        iconName: 'receipt',
        pages: [
          { path: '/finance', label: 'Chi phí & đối soát' },
          { path: '/finance/capital', label: 'Vốn & lợi nhuận', isForOwner: true },
          { path: '/finance/refunds', label: 'Hoàn tiền', requiredScope: 'finance' },
        ],
      },
      {
        path: '/alerts',
        label: 'Giám sát và quy định',
        iconName: 'shield',
        pages: [
          { path: '/alerts', label: 'Cảnh báo vận hành', keywords: ['thông báo'] },
          { path: '/incidents', label: 'Sự cố kỹ thuật' },
          { path: '/audit', label: 'Nhật ký thao tác' },
          { path: '/commerce/policies', label: 'Chính sách nghiệp vụ' },
        ],
      },
    ],
  },
];

/** About whoever sits here and not about the shop: for everybody, at the foot of the menu and behind their name. */
export const APPEARANCE_PAGE = { path: '/appearance', label: 'Giao diện', group: 'Của bạn' } as const;

/** The AI works in an area of its own, with a menu of its own (owner, 2026-12-19). */
const AI_NAVIGATION: readonly INavigationGroup[] = [
  {
    key: 'ai-overview',
    title: 'Vận hành AI',
    items: [
      { path: '/ai', label: 'Tổng quan AI', iconName: 'dashboard', isForStaff: true },
      {
        path: '/ai/inbox',
        label: 'Hộp phê duyệt',
        iconName: 'spark',
        recordsPath: '/ai/threads',
        isForStaff: true,
      },
      { path: '/ai/copilot', label: 'Trợ lý AI', iconName: 'chat' },
      { path: '/ai/tasks', label: 'Công việc', iconName: 'orders', isForStaff: true },
      { path: '/ai/activity', label: 'Hoạt động', iconName: 'clock', isForStaff: true },
    ],
  },
  {
    key: 'ai-growth',
    title: 'Tăng trưởng và hiệu quả',
    items: [
      { path: '/ai/growth', label: 'Kết quả tăng trưởng', iconName: 'trend' },
      { path: '/ai/campaigns', label: 'Chiến dịch của AI', iconName: 'megaphone' },
      { path: '/ai/market', label: 'Dữ liệu thị trường', iconName: 'chart', isForStaff: true },
      { path: '/ai/impact', label: 'Hiệu quả cải tiến', iconName: 'percent', isForStaff: true },
    ],
  },
  {
    key: 'ai-governance',
    title: 'Tri thức và quản trị',
    items: [
      { path: '/ai/assistant', label: 'Trợ lý khách hàng', iconName: 'users' },
      { path: '/ai/knowledge', label: 'Tri thức', iconName: 'book', isForStaff: true },
      { path: '/ai/mcp', label: 'Kết nối MCP', iconName: 'exchange', isForStaff: true },
      { path: '/ai/connections', label: 'Ứng dụng kết nối', iconName: 'lock' },
      { path: '/ai/connections/proposals', label: 'Đề xuất từ ứng dụng', iconName: 'spark' },
      { path: '/ai/audit', label: 'Nhật ký kiểm toán', iconName: 'shield' },
      { path: '/ai/settings', label: 'Cài đặt', iconName: 'density' },
    ],
  },
];

export const isInAiArea = (path: string | undefined): boolean => path === '/ai' || path?.startsWith('/ai/') === true;
const isAboutParts = (path: string): boolean => path === '/parts' || path.startsWith('/parts/');
const areaOf = (path: string): WorkArea => (isInAiArea(path) ? 'ai' : 'shop');

const mayOpen = (
  access: NavAccess,
  { path, isForStaff = false, isForOwner = false, requiredScope }: IDestination,
): boolean => {
  if (access === 'ADMIN') return true;
  const person = access === 'STAFF' ? { role: access, isOwner: false, scopes: [] } : access;
  if (person.role !== 'ADMIN')
    return isForStaff && (isAboutParts(path) ? partRightsOf(person).canRead : areasOf(person).includes(areaOf(path)));
  if (isForOwner) return person.isOwner;
  return requiredScope === undefined || person.isOwner || person.scopes.includes(requiredScope);
};

/** The first page of the day: orders for staff of the shop, the parts for whoever works with them alone. */
export const homeOf = (session: Pick<IAdminSession, 'role' | 'scopes'>): string => {
  if (session.role === 'ADMIN') return '/dashboard';
  const areas = areasOf(session);
  if (areas.includes('shop')) return '/orders';
  return areas.includes('ai') ? '/ai' : '/parts';
};

export interface IListedDestination {
  readonly path: string;
  readonly label: string;
  readonly group: string;
  readonly keywords?: readonly string[] | undefined;
  readonly recordsPath?: string | undefined;
}

/** Every page this person may open, in the order of the menu. */
export const destinationsOf = (access: NavAccess): readonly IListedDestination[] =>
  [...NAVIGATION, ...AI_NAVIGATION].flatMap(({ title, items }) =>
    items
      .flatMap((item): readonly IDestination[] => item.pages ?? [item])
      .filter((destination) => mayOpen(access, destination))
      .map(({ path, label, keywords, recordsPath }) => ({ path, label, group: title, keywords, recordsPath })),
  );

const DESTINATIONS: readonly IListedDestination[] = [...destinationsOf('ADMIN'), APPEARANCE_PAGE];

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

/** Also for a page that is not in the menu: `/orders/new` is part of the orders. */
export const mayOpenPath = (access: NavAccess, path: string): boolean => {
  const page = findDestination(path);
  if (page === APPEARANCE_PAGE) return true;
  return page !== undefined && destinationsOf(access).some((destination) => destination.path === page.path);
};

interface IMenu {
  readonly groups: readonly IAdminNavGroup[];
  readonly otherGroups: readonly IAdminNavGroup[];
}

const menusOf = (access: NavAccess, currentPath: string | undefined): IMenu => {
  const toLink = ({ path, label, keywords }: IDestination) => ({
    key: path,
    label,
    href: path,
    keywords,
    isActive: path === currentPath,
  });
  const rowsOf = (navigation: readonly INavigationGroup[]): readonly IAdminNavGroup[] =>
    navigation
      .map(({ key, title, items }) => ({
        key,
        title,
        items: items.flatMap((item): readonly IAdminNavItem[] => {
          const { iconName, label, path } = item;
          if (!item.pages) return mayOpen(access, item) ? [{ ...toLink(item), iconName }] : [];
          const children = item.pages.filter((page) => mayOpen(access, page)).map(toLink);
          // A list of one page is that page.
          const [only] = children;
          if (only && children.length === 1) return [{ ...only, iconName }];
          return children.length > 0 ? [{ key: `${path}-pages`, label, href: path, iconName, children }] : [];
        }),
      }))
      .filter(({ items }) => items.length > 0);
  const [shop, ai] = [rowsOf(NAVIGATION), rowsOf(AI_NAVIGATION)];
  // On a page of their own, such as the appearance page, whoever works for the AI alone keeps its menu.
  return isInAiArea(currentPath) || shop.length === 0
    ? { groups: ai, otherGroups: shop }
    : { groups: shop, otherGroups: ai };
};

/** The menu of this person, of the shop or of the AI area; `currentPath` is the page they are on. */
export const menuOf = (access: NavAccess, currentPath: string | undefined): readonly IAdminNavGroup[] =>
  menusOf(access, currentPath).groups;

/** The pages of the area this person is not in now, which the search finds too. */
export const otherMenuOf = (access: NavAccess, currentPath: string | undefined): readonly IAdminNavGroup[] =>
  menusOf(access, currentPath).otherGroups;
