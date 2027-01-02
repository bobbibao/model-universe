import type { operations } from '@mu/api-client';
import { type LoaderFunctionArgs, replace } from 'react-router';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { loadSession } from '../../session/utils/session';

type AlertPage =
  operations['AdminNotificationsController_listAlerts_v1']['responses'][200]['content']['application/json'];
type DeliveryPage =
  operations['AdminNotificationsController_listDeliveries_v1']['responses'][200]['content']['application/json'];
type NoticePage =
  operations['AdminNotificationsController_listNotices_v1']['responses'][200]['content']['application/json'];

export type ShopAlert = AlertPage['items'][number];
export type Delivery = DeliveryPage['items'][number];
export type Notice = NoticePage['items'][number];
/** A message of an alert or a notice. */
export type MessageState = ShopAlert['deliveries'][number];

export const PER_PAGE = 20;
export const ALL = 'all';

export type AlertTopic = ShopAlert['topic'];

/** Each is also a Telegram group of the shop. */
export const TOPICS = [
  { value: 'orders', label: 'Đơn hàng' },
  { value: 'shipping', label: 'Vận chuyển' },
  { value: 'payments', label: 'Thanh toán' },
  { value: 'requests', label: 'Yêu cầu của khách' },
  { value: 'system', label: 'Hệ thống' },
] as const satisfies readonly { readonly value: AlertTopic; readonly label: string }[];

export const ALERT_STATUSES = [
  { value: 'open', label: 'Cần xử lý' },
  { value: 'resolved', label: 'Đã xử lý' },
] as const;

export const DELIVERY_STATUSES = [
  { value: 'failed', label: 'Gửi lỗi', tone: 'danger' },
  { value: 'skipped', label: 'Chưa cấu hình kênh', tone: 'warning' },
  { value: 'pending', label: 'Đang chờ gửi', tone: 'neutral' },
  { value: 'sending', label: 'Đang gửi', tone: 'neutral' },
  { value: 'sent', label: 'Đã gửi', tone: 'success' },
  { value: 'cancelled', label: 'Đã hủy', tone: 'neutral' },
] as const satisfies readonly { readonly value: Delivery['status']; readonly label: string; readonly tone: string }[];

export const CHANNELS: Readonly<Record<Delivery['channel'], string>> = {
  email: 'Email',
  telegram: 'Telegram',
  push: 'Trình duyệt',
};

/** Whether staff may ask for it to go out again. */
export const isStuck = ({ status }: Pick<Delivery, 'status'>): boolean =>
  status === 'failed' || status === 'skipped' || status === 'cancelled';

export const fetchDeliveries = async (
  page: number,
  perPage: number,
  status: Delivery['status'] | undefined,
): Promise<DeliveryPage> =>
  bodyOf(
    await shopApi.GET('/api/v1/admin/notifications/deliveries', {
      params: { query: { page, perPage, ...(status && { status }) } },
    }),
  );

/** The topic an address asks for. */
export const topicIn = (search: URLSearchParams): AlertTopic | undefined =>
  TOPICS.find(({ value }) => value === search.get('topic'))?.value;

/** Only what the open tab shows. */
export const loadAlerts = async ({ request }: LoaderFunctionArgs) => {
  const search = new URL(request.url).searchParams;
  const page = Math.max(1, Math.trunc(Number(search.get('page'))) || 1);
  const query = { page, perPage: PER_PAGE };
  const wanted = search.get('status');
  switch (search.get('tab')) {
    case 'deliveries': {
      const status = DELIVERY_STATUSES.find(({ value }) => value === wanted)?.value;
      return { tab: 'deliveries', status } as const;
    }
    case 'notices':
      return {
        tab: 'notices',
        notices: bodyOf(await shopApi.GET('/api/v1/admin/notifications/notices', { params: { query } })),
      } as const;
    default: {
      // What waits for somebody comes first.
      const status =
        wanted === ALL ? undefined : (ALERT_STATUSES.find(({ value }) => value === wanted)?.value ?? 'open');
      const topic = topicIn(search);
      const [answer, session] = await Promise.all([
        shopApi.GET('/api/v1/admin/notifications/alerts', {
          params: { query: { ...query, ...(status && { status }), ...(topic && { topic }) } },
        }),
        loadSession({ request }),
      ]);
      const alerts = bodyOf(answer);
      const lastPage = Math.max(1, Math.ceil(alerts.total / PER_PAGE));
      if (page > lastPage) {
        // The last alert of the last page is settled: on to the page that is the last one now.
        search.set('page', String(lastPage));
        return replace(`/alerts?${search}`);
      }
      return { tab: 'alerts', status, topic, alerts, isOwner: session?.isOwner ?? false } as const;
    }
  }
};
