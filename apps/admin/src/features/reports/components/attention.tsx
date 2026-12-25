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
  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map(({ to, label, detail, count, iconName, isWork = false }) => (
        <li key={to}>
          <Link to={to} className="block h-full rounded-card">
            <StatCard
              label={label}
              value={count}
              detail={detail}
              iconName={iconName}
              tone={isWork && count ? 'warning' : 'default'}
              className="h-full"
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
            className="h-full"
          />
        </Link>
      </li>
    </ul>
  );
};
