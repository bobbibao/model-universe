import { Arrive, arrivingRow, cn, CountUp, Icon, type IconName, Money } from '@mu/ui';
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
  readonly iconName: IconName;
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

const waits = ({ isWork, count }: ITile): boolean => isWork === true && count !== null && count > 0;

const shownTiles = (attention: Attention, role: IAdminSession['role']): readonly ITile[] =>
  tilesOf(attention).filter(({ to, count }) => count !== null && mayOpenPath(role, to.split('?')[0] ?? to));

/** All the pieces of work that wait, as far as this person may see them. */
export const waitingWork = (attention: Attention, role: IAdminSession['role']): number =>
  shownTiles(attention, role)
    .filter(waits)
    .reduce((sum, { count }) => sum + (count ?? 0), 0);

const QUICK_LINKS = [
  { to: '/orders/new', label: 'Tạo đơn bán', iconName: 'bag' },
  { to: '/products/create', label: 'Thêm mô hình', iconName: 'box' },
  { to: '/stock', label: 'Nhập kho', iconName: 'package' },
  { to: '/sales', label: 'Khuyến mãi', iconName: 'ticket' },
  { to: '/buyback', label: 'Thu mua', iconName: 'exchange' },
  { to: '/reservations', label: 'Giữ hàng', iconName: 'calendar' },
] as const;

const FOCUS_RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mist-ink';

interface IRow extends ITile {
  /** Its place in the list, which comes in row by row. */
  readonly index: number;
}

/** Waits for somebody: on the dark panel, where the eye goes first. */
const WorkItem = ({ to, label, detail, count, iconName, index }: IRow) => (
  <li {...arrivingRow(index)}>
    <Link
      to={to}
      className="group/work grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 rounded-2xl bg-night-raised/70 px-3.5 py-2.5 text-night-ink transition-colors duration-200 hover:bg-night-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mist"
    >
      <Icon name={iconName} size={20} />
      <span className="text-base font-semibold">{label}</span>
      <span className="flex items-center gap-3 text-2xl font-semibold tabular-nums transition-transform duration-200 ease-mu before:size-1.5 before:rounded-full before:bg-gold group-hover/work:-translate-x-1">
        {count}
      </span>
      <span className="col-span-2 col-start-2 text-xs text-night-muted">{detail}</span>
    </Link>
  </li>
);

const QuietItem = ({ to, label, detail, count, iconName, index }: IRow) => (
  <li {...arrivingRow(index)}>
    <Link
      to={to}
      className={`group/work grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 rounded-2xl bg-mist/80 py-2 pr-3.5 pl-2 text-mist-ink transition-colors duration-200 hover:bg-mist-deep ${FOCUS_RING}`}
    >
      <span className="row-span-2 inline-flex size-10 items-center justify-center rounded-xl bg-night text-night-ink transition-transform duration-200 ease-mu group-hover/work:scale-105">
        <Icon name={iconName} size={18} />
      </span>
      <span className="text-sm font-semibold">{label}</span>
      <span className="text-lg font-semibold tabular-nums">{count}</span>
      <span className="col-span-2 col-start-2 text-xs text-mist-muted">{detail}</span>
    </Link>
  </li>
);

interface IAttentionBoardProps {
  readonly attention: Attention;
  readonly role: IAdminSession['role'];
  /** Staff have no figures beside it, so its parts stand next to each other. */
  readonly isWide?: boolean;
}

/** The work of today, each count a link to its list: what waits first, then the rest, then the money still to come. */
export const AttentionBoard = ({ attention, role, isWide = false }: IAttentionBoardProps) => {
  const { stats } = attention;
  const tiles = shownTiles(attention, role);
  const waiting = tiles.filter(waits);
  const waitingCount = waitingWork(attention, role);

  return (
    <section
      aria-labelledby="attention"
      className={isWide ? 'grid gap-4 lg:grid-cols-3' : 'flex h-full flex-col gap-4'}
    >
      <Arrive from="right" order={3} className="overflow-clip rounded-mist bg-night p-3 text-night-ink">
        <div className="px-2 pt-2 pb-3.5">
          <h2 id="attention" className="text-xl font-semibold tracking-tight">
            Việc cần xử lý
          </h2>
          <p className="mt-1 text-sm text-night-muted">
            {waitingCount > 0 ? `${waitingCount} đầu việc đang chờ xử lý` : 'Mọi đầu việc đang gọn gàng'}
          </p>
        </div>
        {waiting.length > 0 ? (
          <ul className="space-y-1.5">
            {waiting.map((tile, index) => (
              <WorkItem key={tile.to} {...tile} index={index} />
            ))}
          </ul>
        ) : null}
      </Arrive>
      <Arrive from="right" order={5} className="overflow-clip rounded-mist bg-mist-card p-3">
        <ul className="space-y-1.5">
          {tiles
            .filter((tile) => !waits(tile))
            .map((tile, index) => (
              <QuietItem key={tile.to} {...tile} index={index} />
            ))}
        </ul>
      </Arrive>
      <Arrive from="right" order={7} className={cn('grid', !isWide && 'grow')}>
        <Link
          to="/orders?attention=unpaid"
          className={`flex flex-col justify-center rounded-mist bg-mist-deep p-5 text-mist-ink transition-transform duration-200 ease-mu hover:-translate-y-0.5 ${FOCUS_RING}`}
        >
          <span className="flex items-center gap-2 text-sm font-medium">
            <Icon name="wallet" size={18} />
            Còn phải thu
          </span>
          <CountUp value={stats.receivableVnd}>
            {(shown) => (
              <Money
                amountVnd={shown}
                className="mt-2 text-[1.75rem] leading-tight font-semibold tracking-[-0.035em] text-mist-ink dark:text-mist-ink"
              />
            )}
          </CountUp>
          <span className="mt-1 block text-xs text-mist-muted">{`${stats.unpaidOrders} đơn chưa thu đủ`}</span>
        </Link>
      </Arrive>
    </section>
  );
};

/** The pages somebody opens from here many times a day. */
export const QuickLinks = ({ role }: Pick<IAttentionBoardProps, 'role'>) => {
  const links = QUICK_LINKS.filter(({ to }) => mayOpenPath(role, to));
  if (links.length === 0) return null;
  return (
    <nav aria-labelledby="quick-links" className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <h2 id="quick-links" className="text-base font-semibold text-mist-ink">
        Lối tắt
      </h2>
      <ul className="grid min-w-0 flex-1 grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-2">
        {links.map(({ to, label, iconName }) => (
          <li key={to}>
            <Link
              to={to}
              className={`flex min-h-11 items-center gap-2.5 rounded-full bg-mist-card px-4 text-sm font-medium whitespace-nowrap text-mist-ink transition-colors duration-200 hover:bg-mist-deep ${FOCUS_RING}`}
            >
              <Icon name={iconName} size={17} />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
};
