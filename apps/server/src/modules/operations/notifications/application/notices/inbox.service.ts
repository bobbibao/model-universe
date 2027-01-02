import { Inject, Injectable } from '@nestjs/common';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import {
  ALERT_KINDS,
  type AlertStatus,
  kindsOf,
  LIVE_KINDS,
  pageOf,
  productIdOf,
  type Topic,
  topicOf,
} from '../../domain/alert.policy.js';
import type { NoticeSeverity } from '../../domain/delivery.policy.js';
import {
  ADMIN_ALERT_REPOSITORY,
  type IAdminAlert,
  type IAdminAlertRepository,
  type SeenAlerts,
} from './admin-alert.repository.interface.js';
import { ADMIN_NOTICE_REPOSITORY, type IAdminNoticeRepository } from './admin-notice.repository.interface.js';
import {
  CUSTOMER_NOTICE_REPOSITORY,
  type ICustomerNoticeRecord,
  type ICustomerNoticeRepository,
} from './customer-notice.repository.interface.js';
import { DeliveriesService, type IMessageState } from '../deliveries/deliveries.service.js';
import { LiveNoticesService } from './live-notices.service.js';
import { SystemReadersService } from './system-readers.service.js';

const LIVE_LIMIT = 20;

export interface ICustomerNoticeView {
  readonly id: number;
  readonly kind: string;
  readonly entityId: number;
  readonly details: Readonly<Record<string, unknown>>;
  readonly readAt: string | null;
  readonly createdAt: string;
}

export interface ICustomerNoticePage extends IPage<ICustomerNoticeView> {
  /** Of the whole inbox, whatever the page shows. */
  readonly unreadCount: number;
}

export interface ILiveNotices {
  readonly latestId: number;
  readonly unreadCount: number;
  readonly notices: readonly ICustomerNoticeView[];
}

interface IAlertSummary {
  readonly id: number;
  readonly kind: string;
  readonly orderId: number | null;
  readonly title: string;
  /** Of the admin site, below `/admin/`. */
  readonly page: string;
  readonly createdAt: string;
}

/** An alert in a list, for the person who reads it. */
interface IListedAlertView extends IAlertView {
  readonly isSeen: boolean;
}

export interface IAlertPage extends IPage<IListedAlertView> {
  /** Of all this person is told about, whatever the page shows. */
  readonly openCounts: Readonly<Record<Topic, number>>;
}

export interface IAlertView extends IAlertSummary {
  readonly productId: number | null;
  readonly topic: Topic;
  readonly content: string;
  readonly status: AlertStatus;
  readonly resolvedByUserId: number | null;
  readonly deliveries: readonly IMessageState[];
}

export interface ILiveAlerts {
  readonly latestId: number;
  readonly alerts: readonly (IAlertSummary & { readonly summary: string })[];
}

/** All that counts now, not only what changed: a page that missed something is right again with the next news. */
export interface ILiveStaffNews {
  readonly openCount: number;
  /** Of the open ones, whatever their topic. */
  readonly unseenCount: number;
  /** Of all alerts this person is told about; 0 without any. */
  readonly newestId: number;
  /** The unseen ones about orders, the latest first. */
  readonly alerts: ILiveAlerts['alerts'];
}

export interface IAlertReader {
  readonly userId: number;
  /** Staff do not learn the addresses a message went to. */
  readonly canSeeRecipients: boolean;
}

export interface IAdminNoticeView {
  readonly id: number;
  readonly subject: string;
  readonly message: string;
  readonly severity: NoticeSeverity;
  readonly createdAt: string;
  readonly deliveries: readonly IMessageState[];
}

export interface IOrderMessages {
  readonly alerts: readonly IAlertView[];
  readonly customerNotices: readonly (ICustomerNoticeView & { readonly deliveries: readonly IMessageState[] })[];
}

const toCustomerNotice = ({
  id,
  kind,
  entityId,
  details,
  readAt,
  createdAt,
}: ICustomerNoticeRecord): ICustomerNoticeView => ({
  id,
  kind,
  entityId,
  details,
  readAt: readAt?.toISOString() ?? null,
  createdAt: createdAt.toISOString(),
});

const toLiveAlert = (alert: IAdminAlert): ILiveAlerts['alerts'][number] => {
  const { id, kind, orderId, title, page, content, createdAt } = toAlert(alert);
  return { id, kind, orderId, title, page, summary: content.split('\n')[0] ?? '', createdAt };
};

const toAlert = (alert: IAdminAlert, deliveries: readonly IMessageState[] = []): IAlertView => ({
  id: alert.id,
  kind: alert.kind,
  orderId: alert.orderId,
  productId: productIdOf(alert),
  topic: topicOf(alert.kind),
  page: pageOf(alert),
  title: alert.title,
  content: alert.content,
  status: alert.status,
  resolvedByUserId: alert.resolvedByUserId,
  createdAt: alert.createdAt.toISOString(),
  deliveries,
});

interface IAlertFilter extends IPageRequest {
  readonly status?: AlertStatus | undefined;
  readonly topic?: Topic | undefined;
}

/** What customers find in their inbox, and staff in the admin site. */
@Injectable()
export class InboxService {
  constructor(
    @Inject(CUSTOMER_NOTICE_REPOSITORY) private readonly notices: ICustomerNoticeRepository,
    @Inject(ADMIN_ALERT_REPOSITORY) private readonly alerts: IAdminAlertRepository,
    @Inject(ADMIN_NOTICE_REPOSITORY) private readonly adminNotices: IAdminNoticeRepository,
    private readonly deliveries: DeliveriesService,
    private readonly live: LiveNoticesService,
    private readonly systemReaders: SystemReadersService,
  ) {}

  async listOfCustomer(
    userId: number,
    filter: IPageRequest & { readonly isRead?: boolean | undefined },
  ): Promise<ICustomerNoticePage> {
    const [{ items, ...page }, unreadCount] = await Promise.all([
      this.notices.list(userId, filter),
      this.notices.countUnread(userId),
    ]);
    return { ...page, items: items.map(toCustomerNotice), unreadCount };
  }

  /** The notices since the last one a page knows, and how many are unread. */
  async readNews(userId: number, after: number | undefined): Promise<ILiveNotices> {
    const [newest, unreadCount] = await Promise.all([this.notices.latestId(userId), this.notices.countUnread(userId)]);
    const latestId = Math.max(newest, after ?? 0);
    if (after === undefined || latestId === after) return { latestId, unreadCount, notices: [] };
    const notices = await this.notices.listBetween(userId, after, latestId, LIVE_LIMIT);
    return { latestId, unreadCount, notices: notices.map(toCustomerNotice) };
  }

  markAllRead(userId: number): Promise<void> {
    return this.notices.markAllRead(userId, new Date());
  }

  async markRead(noticeId: number, userId: number): Promise<ICustomerNoticeView> {
    const notice = await this.notices.find(noticeId, userId);
    if (!notice) throw new NotFoundError('The notice was not found.');
    if (notice.readAt) return toCustomerNotice(notice);
    const readAt = new Date();
    await this.notices.markRead(noticeId, readAt);
    return toCustomerNotice({ ...notice, readAt });
  }

  /** Without the work that was done since somebody looked last. */
  async listAlerts(
    { topic, ...filter }: IAlertFilter,
    { userId, canSeeRecipients }: IAlertReader,
  ): Promise<IAlertPage> {
    await this.settleFinished();
    const kinds = await this.systemReaders.kindsFor(userId);
    const [{ items, ...page }, open] = await Promise.all([
      this.alerts.list({ ...filter, kinds: topic ? kindsOf(topic).filter((kind) => kinds.includes(kind)) : kinds }),
      this.alerts.countOpenByKind(kinds),
    ]);
    const [views, seen] = await Promise.all([
      this.withStates(items, canSeeRecipients),
      this.alerts.seenAmong(
        userId,
        items.map(({ id }) => id),
      ),
    ]);
    const countOf = (one: Topic) => kindsOf(one).reduce((sum, kind) => sum + (open.get(kind) ?? 0), 0);
    return {
      ...page,
      items: views.map((alert) => ({ ...alert, isSeen: seen.has(alert.id) })),
      openCounts: {
        orders: countOf('orders'),
        shipping: countOf('shipping'),
        payments: countOf('payments'),
        requests: countOf('requests'),
        system: countOf('system'),
      },
    };
  }

  /** The minute job, and every look at the list: nobody settles by hand what was done on another page. */
  async settleFinished(): Promise<void> {
    if ((await this.alerts.settleFinished()) > 0) this.live.announce('staff');
  }

  /** The alerts about orders since the last one a page showed. */
  async listLiveAlerts(after: number | undefined): Promise<ILiveAlerts> {
    // Read first: an alert that is added meanwhile comes next time.
    const newest = await this.alerts.latestId(ALERT_KINDS);
    if (after === undefined) return { latestId: newest, alerts: [] };
    const alerts = await this.alerts.listBetween(LIVE_KINDS, after, newest, LIVE_LIMIT);
    return {
      latestId: alerts.length === LIVE_LIMIT ? (alerts.at(-1)?.id ?? newest) : Math.max(newest, after),
      alerts: alerts.map(toLiveAlert),
    };
  }

  async readStaffNews(userId: number): Promise<ILiveStaffNews> {
    const kinds = await this.systemReaders.kindsFor(userId);
    const [openCount, unseenCount, newestId, unseen] = await Promise.all([
      this.alerts.countOpen(kinds),
      this.alerts.countUnseen(userId, kinds),
      this.alerts.latestId(kinds),
      this.alerts.listUnseen(userId, LIVE_KINDS, LIVE_LIMIT),
    ]);
    return { openCount, unseenCount, newestId, alerts: unseen.map(toLiveAlert) };
  }

  /** On one page or device, and so on all of this person. */
  async markSeen(userId: number, seen: SeenAlerts): Promise<void> {
    await this.alerts.markSeen(userId, seen);
    this.live.announce('staff');
  }

  async resolveAlert(alertId: number, actorUserId: number): Promise<IAlertView> {
    const alert = await this.alerts.resolve(alertId, actorUserId);
    if (!alert) throw new NotFoundError('The alert was not found.');
    this.live.announce('staff');
    const states = await this.deliveries.statesOf('admin_alert', [alertId], true);
    return toAlert(alert, states.get(alertId));
  }

  async listAdminNotices(request: IPageRequest): Promise<IPage<IAdminNoticeView>> {
    const { items, ...page } = await this.adminNotices.list(request);
    const states = await this.deliveries.statesOf(
      'admin_notification',
      items.map(({ id }) => id),
      true,
    );
    return {
      ...page,
      items: items.map(({ createdAt, ...notice }) => ({
        ...notice,
        createdAt: createdAt.toISOString(),
        deliveries: states.get(notice.id) ?? [],
      })),
    };
  }

  /** Everything the shop and the customer heard about an order. */
  async listOfOrder(orderId: number, canSeeRecipients: boolean): Promise<IOrderMessages> {
    const [alerts, notices] = await Promise.all([this.alerts.listOfOrder(orderId), this.notices.listOfOrder(orderId)]);
    const states = await this.deliveries.statesOf(
      'customer_notification',
      notices.map(({ id }) => id),
      canSeeRecipients,
    );
    const customerNotices = notices.map((notice) => ({
      ...toCustomerNotice(notice),
      deliveries: states.get(notice.id) ?? [],
    }));
    return { alerts: await this.withStates(alerts, canSeeRecipients), customerNotices };
  }

  private async withStates(alerts: readonly IAdminAlert[], canSeeRecipients: boolean): Promise<IAlertView[]> {
    const states = await this.deliveries.statesOf(
      'admin_alert',
      alerts.map(({ id }) => id),
      canSeeRecipients,
    );
    return alerts.map((alert) => toAlert(alert, states.get(alert.id)));
  }
}
