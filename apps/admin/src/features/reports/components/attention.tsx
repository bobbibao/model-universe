import { type IStatCardProps, StatCard } from '@mu/ui';
import { Link } from 'react-router';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { OPEN_REFUNDS } from '../../refunds/utils/refund';
import { type IAdminSession, mayManageRefunds } from '../../session/utils/session';
import { mayOpenPath } from '../../shell/utils/navigation';

/** What waits for the shop now, as far as this person may see it. */
export const loadAttention = async (session: IAdminSession) => {
  const isAdmin = session.role === 'ADMIN';
  const [stats, soldOut, alerts, refunds] = await Promise.all([
    shopApi.GET('/api/v1/admin/orders/stats').then(bodyOf),
    shopApi.GET('/api/v1/admin/products', { params: { query: { stock: [0], perPage: 1 } } }).then(bodyOf),
    isAdmin
      ? shopApi
          .GET('/api/v1/admin/notifications/alerts', { params: { query: { status: 'open', perPage: 1 } } })
          .then(bodyOf)
      : null,
    mayManageRefunds(session) ? shopApi.GET('/api/v1/admin/refunds').then(bodyOf) : null,
  ]);
  return {
    stats,
    soldOut: soldOut.total,
    openAlerts: alerts?.total ?? null,
    openRefunds: refunds?.refunds.filter(({ status }) => OPEN_REFUNDS.includes(status)).length ?? null,
  };
};
type Attention = Awaited<ReturnType<typeof loadAttention>>;

interface ITile {
  readonly to: string;
  readonly label: string;
  readonly detail: string;
  /** `null`: this person may not see it. */
  readonly count: number | null;
  readonly iconName: NonNullable<IStatCardProps['iconName']>;
  /** More than none of it is work, not only a figure. */
  readonly isWork?: boolean;
}

const tilesOf = ({ stats, soldOut, openAlerts, openRefunds }: Attention): readonly ITile[] => [
  {
    ...{ to: '/orders?attention=to_confirm', label: 'Chờ xác nhận', count: stats.toConfirm, isWork: true },
    ...{ detail: 'Đơn cần xác nhận để tạo vận đơn', iconName: 'shield' },
  },
  {
    ...{ to: '/orders?status=PROCESSING', label: 'Chờ xử lý', count: stats.processing, isWork: true },
    ...{ detail: 'Đơn cần đóng gói và giao vận chuyển', iconName: 'orders' },
  },
  {
    ...{ to: '/orders?attention=cancellation', label: 'Yêu cầu hủy', count: stats.cancellationRequests },
    ...{ detail: 'Khách đang chờ trả lời', iconName: 'alert', isWork: true },
  },
  {
    ...{ to: '/finance/refunds', label: 'Hoàn tiền', count: openRefunds, isWork: true },
    ...{ detail: 'Khoản chờ duyệt hoặc chờ chuyển', iconName: 'receipt' },
  },
  {
    ...{ to: '/alerts', label: 'Cảnh báo', count: openAlerts, isWork: true },
    ...{ detail: 'Về giao hàng, thanh toán, giá', iconName: 'bell' },
  },
  {
    ...{ to: '/orders?status=SHIPPED', label: 'Đang giao', count: stats.shipping },
    ...{ detail: 'Theo dõi hành trình', iconName: 'truck' },
  },
  {
    ...{ to: '/products?stock=0', label: 'Hết hàng', count: soldOut },
    ...{ detail: 'Mô hình cần nhập thêm hoặc ẩn', iconName: 'box' },
  },
];

const QUICK_LINKS = [
  { to: '/orders/new', label: 'Tạo đơn bán' },
  { to: '/products/create', label: 'Thêm mô hình' },
  { to: '/stock', label: 'Nhập kho' },
  { to: '/sales', label: 'Khuyến mãi' },
  { to: '/buyback', label: 'Thu mua' },
  { to: '/reservations', label: 'Giữ hàng' },
] as const;

interface IAttentionBoardProps {
  readonly attention: Attention;
  readonly role: IAdminSession['role'];
}

/** The work of today, each count a link to its list. */
export const AttentionBoard = ({ attention, role }: IAttentionBoardProps) => {
  const tiles = tilesOf(attention).filter(
    ({ to, count }) => count !== null && mayOpenPath(role, to.split('?')[0] ?? to),
  );
  const { stats } = attention;
  const waitingCount = tiles.reduce((sum, tile) => sum + (tile.isWork && tile.count ? tile.count : 0), 0);
  const quickLinks = QUICK_LINKS.filter(({ to }) => mayOpenPath(role, to));

  return (
    <section
      aria-labelledby="attention"
      className="rounded-card border border-ivory-line bg-surface p-4 dark:border-strokedark dark:bg-boxdark"
    >
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="attention" className="text-base font-semibold">
          Việc cần xử lý
        </h2>
        <p className="text-xs text-muted dark:text-bodydark">
          {waitingCount > 0 ? `${waitingCount} đầu việc đang chờ xử lý` : 'Mọi đầu việc đang gọn gàng'}
        </p>
      </div>
      <ul className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {tiles.map(({ to, label, detail, count, iconName, isWork = false }) => (
          <li key={to}>
            <Link to={to} className="block h-full rounded-card">
              <StatCard
                label={label}
                value={count}
                detail={detail}
                iconName={iconName}
                tone={isWork && count ? 'warning' : 'default'}
                className={`h-full p-3.5 ${count === 0 ? 'border-dashed' : ''}`}
              />
            </Link>
          </li>
        ))}
        <li>
          <Link to="/orders?attention=unpaid" className="block h-full rounded-card">
            <StatCard
              label="Còn phải thu"
              amountVnd={stats.receivableVnd}
              detail={`${stats.unpaidOrders} đơn chưa thu đủ`}
              iconName="receipt"
              className={`h-full p-3.5 ${stats.receivableVnd === 0 ? 'border-dashed' : ''}`}
            />
          </Link>
        </li>
      </ul>
      {quickLinks.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-dashed border-ivory-line pt-3 text-xs dark:border-strokedark">
          <span className="font-medium text-muted dark:text-bodydark">Lối tắt:</span>
          {quickLinks.map(({ to, label }) => (
            <Link
              key={to}
              to={to}
              className="inline-flex min-h-11 items-center rounded-full border border-ivory-line bg-ivory-tint px-3 font-medium text-ink transition-colors hover:border-brand hover:text-brand dark:border-strokedark dark:bg-boxdark-2 dark:text-white"
            >
              {label}
            </Link>
          ))}
        </div>
      ) : null}
    </section>
  );
};
