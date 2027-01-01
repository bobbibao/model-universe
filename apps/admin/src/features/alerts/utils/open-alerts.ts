import { formatDate, type IconName } from '@mu/ui';
import { assertDone, bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { orderPath } from '../../orders/utils/order';
import { mayOpenPath } from '../../shell/utils/navigation';
import { PER_PAGE, type ShopAlert } from './alert';

/** The newest alerts that nobody has settled. */
export const fetchOpenAlerts = async () =>
  bodyOf(
    await shopApi.GET('/api/v1/admin/notifications/alerts', {
      params: { query: { page: 1, perPage: PER_PAGE, status: 'open' } },
    }),
  );

export const settleAlert = async (alertId: number, headers: { readonly 'idempotency-key': string }): Promise<void> => {
  assertDone(
    await shopApi.PUT('/api/v1/admin/notifications/alerts/{alertId}/resolution', {
      params: { path: { alertId } },
      headers,
    }),
  );
};

type Access = Parameters<typeof mayOpenPath>[0];

/** Where the work of an alert is done; the order it is about for who may not open that page. */
export const alertPath = ({ page, orderId }: Pick<ShopAlert, 'page' | 'orderId'>, access: Access): string => {
  const path = `/${page}`;
  if (mayOpenPath(access, path)) return path;
  return orderId === null ? '/alerts' : orderPath(orderId);
};

/** What the button to each page says. The pages are the server's; one nobody has met here gets the plain words. */
const ACTIONS: readonly (readonly [start: string, label: string])[] = [
  ['/reservations', 'Mở phiếu giữ hàng'],
  ['/returns', 'Mở yêu cầu hỗ trợ'],
  ['/partner-listings', 'Mở hàng của đối tác'],
  ['/partners', 'Mở hồ sơ đối tác'],
  ['/buyback', 'Mở yêu cầu thu mua'],
  ['/pawn', 'Mở hợp đồng cầm cố'],
  ['/loyalty/claims', 'Duyệt yêu cầu tích điểm'],
  ['/finance/refunds', 'Mở hoàn tiền'],
  ['/finance', 'Mở đối soát'],
  ['/contacts', 'Mở tin nhắn của khách'],
  ['/incidents', 'Mở sự cố kỹ thuật'],
  ['/pricing/reconciliation', 'Mở đối soát khuyến mãi'],
];

/** The button of an alert; an alert that is handled on no other page has none. */
export const alertActionOf = (
  alert: Pick<ShopAlert, 'page' | 'orderId'>,
  access: Access,
): { readonly path: string; readonly label: string } | undefined => {
  const path = alertPath(alert, access);
  if (path === '/alerts') return undefined;
  const [, thing, id] = path.split('/');
  if (thing === 'orders' && id) return { path, label: `Mở đơn #${id}` };
  if (thing === 'products' && id) return { path, label: `Mở sản phẩm #${id}` };
  return { path, label: ACTIONS.find(([start]) => path.startsWith(start))?.[1] ?? 'Mở trang xử lý' };
};

interface IAlertLook {
  readonly iconName: IconName;
  readonly className: string;
}

const LOOKS: readonly (IAlertLook & { readonly about: RegExp })[] = [
  {
    about: /error|fail|overdue|problem|exception|discrepancy/,
    iconName: 'alert',
    className: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200',
  },
  {
    about: /payment|refund|deposit|reconcil/,
    iconName: 'wallet',
    className: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  },
  {
    about: /return|buyback|cancel/,
    iconName: 'exchange',
    className: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  },
  {
    about: /order|shipment|handover|meeting/,
    iconName: 'orders',
    className: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  },
  { about: /pawn|hold|reservation/, iconName: 'shield', className: 'bg-mist-deep text-mist-ink' },
  { about: /contact/, iconName: 'chat', className: 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200' },
  {
    about: /partner|listing/,
    iconName: 'users',
    className: 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200',
  },
  { about: /catalog|stock|product/, iconName: 'box', className: 'bg-mist-deep text-mist-ink' },
];
const PLAIN_LOOK: IAlertLook = { iconName: 'bell', className: 'bg-mist-deep text-mist-ink' };

/** The kinds are the server's and grow there; one nobody has met here has a plain bell. */
export const alertLookOf = (kind: string): IAlertLook => LOOKS.find(({ about }) => about.test(kind)) ?? PLAIN_LOOK;

const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;
const DAY_HOURS = 24;

export const agoText = (at: string, now = Date.now()): string => {
  const minutes = Math.floor((now - Date.parse(at)) / MINUTE_MS);
  if (minutes < 1) return 'Vừa xong';
  if (minutes < HOUR_MINUTES) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / HOUR_MINUTES);
  return hours < DAY_HOURS ? `${hours} giờ trước` : formatDate(at);
};

const SEEN_KEY = 'admin-alerts-seen';

/** The newest alert somebody has seen in this browser. Seen is not settled: the alert stays open for everybody. */
export const readSeenAlertId = (): number => {
  try {
    return Number(localStorage.getItem(SEEN_KEY)) || 0;
  } catch {
    return 0;
  }
};

export const keepSeenAlertId = (id: number): void => {
  try {
    localStorage.setItem(SEEN_KEY, String(id));
  } catch {
    // Closed storage: seen until the page is closed.
  }
};
