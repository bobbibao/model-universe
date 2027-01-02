import { Inject, Injectable } from '@nestjs/common';
import type { Mailbox } from '#common/application/mailer.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { businessDay, businessTime } from '#common/domain/business-day.js';
import { IdentityFacade } from '../../../../customers/identity/index.js';
import { type AlertKind, isEmailed, pageOf, type Topic, topicOf } from '../../domain/alert.policy.js';
import { type DeliverySource, NOTICES_PER_DAY, type NoticeSeverity } from '../../domain/delivery.policy.js';
import { renderAlert } from '../announcements/notice-email.js';
import {
  ADMIN_ALERT_REPOSITORY,
  type IAdminAlert,
  type IAdminAlertRepository,
} from './admin-alert.repository.interface.js';
import { ADMIN_NOTICE_REPOSITORY, type IAdminNoticeRepository } from './admin-notice.repository.interface.js';
import type { IChatMessage } from '../deliveries/chat-notifier.interface.js';
import { CUSTOMER_NOTICE_REPOSITORY, type ICustomerNoticeRepository } from './customer-notice.repository.interface.js';
import {
  DELIVERY_REPOSITORY,
  type IDeliveryRepository,
  type INewDelivery,
} from '../deliveries/delivery.repository.interface.js';
import { type INotificationOptions, NOTIFICATION_OPTIONS } from '../announcements/notification-options.interface.js';
import type { PushMessage } from '../deliveries/push-sender.interface.js';
import { LiveNoticesService } from './live-notices.service.js';
import { PreferencesService } from './preferences.service.js';
import { SystemReadersService } from './system-readers.service.js';

const TITLE_LENGTH = 255;

export interface ICustomerNotice {
  /** `null` for a sale at the counter to somebody without an account: nobody to tell. */
  readonly customerUserId: number | null;
  readonly kind: string;
  /** The order, reservation, contract or member it is about. */
  readonly entityId: number;
  /** The same key is one notice, however often its cause is reported. */
  readonly dedupeKey: string;
  /** What the inbox shows. */
  readonly details: Readonly<Record<string, unknown>>;
  /** `null`: only in the inbox. */
  readonly email: { readonly subject: string; readonly html: string; readonly mailbox?: Mailbox } | null;
}

export interface IAlert {
  readonly kind: AlertKind;
  readonly orderId: number | null;
  readonly dedupeKey: string;
  readonly title: string;
  readonly lines: readonly string[];
  /** Where it is handled in the admin site, when `pageOf` cannot tell it from the key. */
  readonly page?: string | null;
}

export interface IAdminNotice {
  readonly subject: string;
  readonly message: string;
  readonly severity: NoticeSeverity;
  /** The same key is sent once a day. */
  readonly dedupeKey: string | null;
  /** Without the limits of a day: what the agent stopped by itself is always told. */
  readonly isAlwaysSent?: boolean;
}
export interface IAlertList {
  readonly kind: AlertKind;
  readonly alerts: readonly Pick<IAlert, 'dedupeKey' | 'title' | 'lines'>[];
}

/** `repeated` and `over_limit`: it is in the admin site, and nobody gets a message about it. */
export type NoticeOutcome = 'sent' | 'repeated' | 'over_limit';

/** Nobody settled the alert: it ended by itself, and now it is back. */
const isNews = (alert: IAdminAlert, words: Pick<IAdminAlert, 'title' | 'content'>): boolean =>
  alert.title !== words.title ||
  alert.content !== words.content ||
  (alert.status === 'resolved' && alert.resolvedByUserId === null);

/**
 * Saves what people have to know, with the messages about it, in the transaction of its cause. `DeliveriesService` sends
 * them later, so a channel that fails or is not configured never loses a notice.
 */
@Injectable()
export class NoticesService {
  private readonly shopUrl: string;
  private readonly adminSite: string;

  constructor(
    @Inject(CUSTOMER_NOTICE_REPOSITORY) private readonly customerNotices: ICustomerNoticeRepository,
    @Inject(ADMIN_ALERT_REPOSITORY) private readonly alerts: IAdminAlertRepository,
    @Inject(ADMIN_NOTICE_REPOSITORY) private readonly adminNotices: IAdminNoticeRepository,
    @Inject(DELIVERY_REPOSITORY) private readonly deliveries: IDeliveryRepository,
    @Inject(NOTIFICATION_OPTIONS) options: INotificationOptions,
    private readonly identity: IdentityFacade,
    private readonly preferences: PreferencesService,
    private readonly live: LiveNoticesService,
    private readonly systemReaders: SystemReadersService,
  ) {
    this.shopUrl = options.shopUrl;
    this.adminSite = options.adminUrl;
  }

  async notifyCustomer({ customerUserId, email, ...notice }: ICustomerNotice, unit: ITransaction): Promise<void> {
    if (customerUserId === null) return;
    const { hasInbox, hasEmail, hasPush } = await this.preferences.choiceFor(customerUserId, notice.kind, unit);
    // Kept in any case, for the staff and against telling it twice.
    const id = await this.customerNotices.add({ ...notice, userId: customerUserId, isShown: hasInbox }, unit);
    if (id === null) return;
    if (hasInbox) this.live.announceAfterCommit(customerUserId, unit);
    if (!email) return;
    const customer = (await this.identity.contactsOf([customerUserId], unit)).get(customerUserId);
    if (!customer?.isActive) return;
    const { html: body, ...message } = email;
    const push: PushMessage = { title: email.subject, url: `${this.shopUrl}/vi/account/notifications` };
    const browsers = hasPush ? await this.preferences.browsersOf(customerUserId, unit) : [];
    const deliveries: INewDelivery[] = [
      ...(hasEmail ? [{ channel: 'email' as const, recipient: customer.email, body, ...message }] : []),
      ...browsers.map((browserId) => ({
        ...{ channel: 'push' as const, recipient: String(browserId), recipientName: customer.email },
        subject: email.subject,
        body: JSON.stringify(push),
      })),
    ];
    await this.addDeliveries(deliveries, 'customer_notification', id, unit);
  }

  async alertAdmins({ lines, page = null, ...alert }: IAlert, unit: ITransaction): Promise<void> {
    const { kind, orderId, dedupeKey } = alert;
    const title = alert.title.slice(0, TITLE_LENGTH);
    const said = lines.filter((line) => line !== '');
    const id = await this.alerts.add({ kind, orderId, dedupeKey, title, content: said.join('\n'), page }, unit);
    if (id === null) return;
    this.live.announceAfterCommit('staff', unit);
    const handledAt = pageOf({ dedupeKey, orderId, page });
    const link = {
      text: handledAt.startsWith('orders/') ? 'Mở đơn hàng' : 'Mở trang quản trị',
      url: this.adminUrl(handledAt),
    };
    const mailbox = orderId === null ? 'general' : 'orders';
    const html = renderAlert(title, said, link.url, this.shopUrl);
    const deliveries = [
      this.chatDelivery(topicOf(kind), { title, lines: said, link }),
      ...(isEmailed(kind) ? await this.emailsToAdmins(topicOf(kind), { subject: title, html, mailbox }, unit) : []),
    ];
    await this.addDeliveries(deliveries, 'admin_alert', id, unit);
  }

  /**
   * A list of work that nobody gets a message about: exactly these are open afterwards. What staff settled stays settled
   * until its words change.
   */
  async keepAlerts({ kind, alerts }: IAlertList, unit: ITransaction): Promise<void> {
    const known = new Map((await this.alerts.listOfKind(kind, unit)).map((alert) => [alert.dedupeKey, alert]));
    for (const { dedupeKey, title, lines } of alerts) {
      const words = { title: title.slice(0, TITLE_LENGTH), content: lines.join('\n') };
      const alert = known.get(dedupeKey);
      known.delete(dedupeKey);
      if (!alert) await this.alerts.add({ kind, orderId: null, dedupeKey, page: null, ...words }, unit);
      else if (isNews(alert, words))
        await this.alerts.update(alert.id, { ...words, status: 'open', resolvedByUserId: null }, unit);
    }
    for (const { id, status } of known.values())
      if (status === 'open') await this.alerts.update(id, { status: 'resolved' }, unit);
  }

  /** What the agent and the ads did. Every notice is kept; at most `NOTICES_PER_DAY` a day are sent. */
  async noticeAdmins(
    { subject, message, isAlwaysSent = false, ...notice }: IAdminNotice,
    unit: ITransaction,
  ): Promise<NoticeOutcome> {
    const today = await this.adminNotices.lockSentKeys(businessTime(businessDay(new Date())), unit);
    const isRepeated = !isAlwaysSent && notice.dedupeKey !== null && today.includes(notice.dedupeKey);
    const outcome = isRepeated ? 'repeated' : !isAlwaysSent && today.length >= NOTICES_PER_DAY ? 'over_limit' : 'sent';
    const title = subject.slice(0, TITLE_LENGTH);
    const lines = message.split('\n').filter((line) => line !== '');
    const link = { text: 'Mở trang quản trị', url: this.adminUrl('alerts') };
    const html = renderAlert(title, lines, link.url, this.shopUrl);
    const deliveries =
      outcome === 'sent'
        ? [
            this.chatDelivery('system', { title, lines, link }),
            ...(await this.emailsToAdmins('system', { subject: title, html, mailbox: 'general' }, unit)),
          ]
        : [];
    const id = await this.adminNotices.add({ ...notice, subject: title, message, recipients: deliveries.length }, unit);
    await this.addDeliveries(deliveries, 'admin_notification', id, unit);
    return outcome;
  }

  private adminUrl(page: string): string {
    return `${this.adminSite}/admin/${page}`;
  }

  private chatDelivery(topic: Topic, message: IChatMessage): INewDelivery {
    return { channel: 'telegram', recipient: topic, subject: message.title, body: JSON.stringify(message) };
  }

  private async emailsToAdmins(
    topic: Topic,
    { subject, html: body, mailbox }: { subject: string; html: string; mailbox: Mailbox },
    unit: ITransaction,
  ): Promise<INewDelivery[]> {
    const recipients =
      topic === 'system'
        ? await this.systemReaders.emails(unit)
        : (await this.identity.listAdmins(unit)).map(({ email }) => email);
    return recipients.map((recipient) => ({ channel: 'email', recipient, subject, body, mailbox }));
  }

  private async addDeliveries(
    deliveries: readonly INewDelivery[],
    sourceType: DeliverySource,
    sourceId: number,
    unit: ITransaction,
  ): Promise<void> {
    await this.deliveries.add(
      deliveries.map((delivery) => ({ ...delivery, subject: delivery.subject.slice(0, TITLE_LENGTH) })),
      { type: sourceType, id: sourceId },
      unit,
    );
  }
}
