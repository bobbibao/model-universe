import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Op } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { Mailbox } from '#common/application/mailer.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { businessDay, businessTime } from '#common/domain/business-day.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { Env } from '#platform/config/env.schema.js';
import { IdentityFacade } from '../../../../customers/identity/index.js';
import { AdminAlertModel } from '../../infrastructure/persistence/admin-alert.model.js';
import { AdminNoticeModel, type NoticeSeverity } from '../../infrastructure/persistence/admin-notice.model.js';
import { type AlertKind, isEmailed, type Topic, topicOf } from '../../domain/alert.policy.js';
import type { IChatMessage } from '../ports/chat-notifier.interface.js';
import { CustomerNoticeModel } from '../../infrastructure/persistence/customer-notice.model.js';
import { NOTICES_PER_DAY } from '../../domain/delivery.policy.js';
import { DeliveryModel, type DeliverySource } from '../../infrastructure/persistence/delivery.model.js';
import { LiveNoticesService } from './live-notices.service.js';
import { PreferencesService } from './preferences.service.js';
import type { PushMessage } from '../ports/push-sender.interface.js';
import { renderAlert } from '../messages/notice-email.js';

const TITLE_LENGTH = 255;
/** Two notices at the same moment count each other. */
const NOTICE_LOCK = 836_211;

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
  /** The page of the admin site it is about, when that is not the order. */
  readonly page?: string;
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

type NewDelivery = Pick<DeliveryModel, 'channel' | 'recipient' | 'subject' | 'body'> & { readonly mailbox?: Mailbox };

/** Nobody settled the row: it ended by itself, and now it is back. */
const isNews = (row: AdminAlertModel, words: Pick<AdminAlertModel, 'title' | 'content'>): boolean =>
  row.title !== words.title ||
  row.content !== words.content ||
  (row.status === 'resolved' && row.resolvedByUserId === null);

/**
 * Saves what people have to know, with the messages about it, in the transaction of its cause. `DeliveriesService` sends
 * them later, so a channel that fails or is not configured never loses a notice.
 */
@Injectable()
export class NoticesService {
  private readonly shopUrl: string;

  constructor(
    config: ConfigService<Env, true>,
    private readonly identity: IdentityFacade,
    private readonly sequelize: Sequelize,
    private readonly preferences: PreferencesService,
    private readonly live: LiveNoticesService,
  ) {
    this.shopUrl = config.get('SHOP_PUBLIC_URL', { infer: true });
  }

  async notifyCustomer({ customerUserId, email, ...notice }: ICustomerNotice, unit: ITransaction): Promise<void> {
    if (customerUserId === null) return;
    const { hasInbox, hasEmail, hasPush } = await this.preferences.choiceFor(customerUserId, notice.kind, unit);
    const now = new Date();
    const [row, isNew] = await CustomerNoticeModel.findOrCreate({
      where: { dedupeKey: notice.dedupeKey },
      // Kept in any case, for the staff and against telling it twice; a cancelled one is not in the inbox.
      defaults: { ...notice, userId: customerUserId, availableAt: now, cancelledAt: hasInbox ? null : now },
      transaction: toSequelizeTransaction(unit),
    });
    if (!isNew) return;
    if (hasInbox) this.live.announceAfterCommit(customerUserId, unit);
    if (!email) return;
    const customer = (await this.identity.contactsOf([customerUserId], unit)).get(customerUserId);
    if (!customer?.isActive) return;
    const { html: body, ...message } = email;
    const push: PushMessage = { title: email.subject, url: `${this.shopUrl}/vi/account/notifications` };
    const browsers = hasPush ? await this.preferences.browsersOf(customerUserId, unit) : [];
    const deliveries: NewDelivery[] = [
      ...(hasEmail ? [{ channel: 'email' as const, recipient: customer.email, body, ...message }] : []),
      ...browsers.map((browserId) => ({
        ...{ channel: 'push' as const, recipient: String(browserId), subject: email.subject },
        body: JSON.stringify(push),
      })),
    ];
    await this.addDeliveries(deliveries, 'customer_notification', row.id as number, unit);
  }

  async alertAdmins({ lines, page, ...alert }: IAlert, unit: ITransaction): Promise<void> {
    const { kind, orderId, dedupeKey } = alert;
    const title = alert.title.slice(0, TITLE_LENGTH);
    const said = lines.filter((line) => line !== '');
    const [row, isNew] = await AdminAlertModel.findOrCreate({
      where: { dedupeKey },
      defaults: { kind, orderId, dedupeKey, title, content: said.join('\n') },
      transaction: toSequelizeTransaction(unit),
    });
    if (!isNew) return;
    this.live.announceAfterCommit('staff', unit);
    const link =
      orderId === null
        ? { text: 'Mở trang quản trị', url: this.adminUrl(page ?? 'alerts') }
        : { text: 'Mở đơn hàng', url: this.adminUrl(`orders/${orderId}`) };
    const mailbox = orderId === null ? 'general' : 'orders';
    const html = renderAlert(title, said, link.url, this.shopUrl);
    const deliveries = [
      this.chatDelivery(topicOf(kind), { title, lines: said, link }),
      ...(isEmailed(kind) ? await this.emailsToAdmins({ subject: title, html, mailbox }, unit) : []),
    ];
    await this.addDeliveries(deliveries, 'admin_alert', row.id as number, unit);
  }

  /**
   * A list of work that nobody gets a message about: exactly these are open afterwards. What staff settled stays settled
   * until its words change.
   */
  async keepAlerts({ kind, alerts }: IAlertList, unit: ITransaction): Promise<void> {
    const transaction = toSequelizeTransaction(unit);
    const known = new Map(
      (await AdminAlertModel.findAll({ where: { kind }, transaction })).map((row) => [row.dedupeKey, row]),
    );
    for (const { dedupeKey, title, lines } of alerts) {
      const words = { title: title.slice(0, TITLE_LENGTH), content: lines.join('\n') };
      const row = known.get(dedupeKey);
      known.delete(dedupeKey);
      if (!row) await AdminAlertModel.create({ kind, dedupeKey, ...words }, { transaction });
      else if (isNews(row, words))
        await row.update({ ...words, status: 'open', resolvedByUserId: null }, { transaction });
    }
    for (const row of known.values())
      if (row.status === 'open') await row.update({ status: 'resolved' }, { transaction });
  }

  /** What the agent and the ads did. Every notice is kept; at most `NOTICES_PER_DAY` a day are sent. */
  async noticeAdmins(
    { subject, message, isAlwaysSent = false, ...notice }: IAdminNotice,
    unit: ITransaction,
  ): Promise<NoticeOutcome> {
    const transaction = toSequelizeTransaction(unit);
    await this.sequelize.query('SELECT pg_advisory_xact_lock(:lock)', {
      replacements: { lock: NOTICE_LOCK },
      transaction,
    });
    const today = await AdminNoticeModel.findAll({
      attributes: ['dedupeKey'],
      where: { createdAt: { [Op.gte]: businessTime(businessDay(new Date())) }, recipients: { [Op.gt]: 0 } },
      transaction,
    });
    const isRepeated =
      !isAlwaysSent && notice.dedupeKey !== null && today.some(({ dedupeKey }) => dedupeKey === notice.dedupeKey);
    const outcome = isRepeated ? 'repeated' : !isAlwaysSent && today.length >= NOTICES_PER_DAY ? 'over_limit' : 'sent';
    const title = subject.slice(0, TITLE_LENGTH);
    const lines = message.split('\n').filter((line) => line !== '');
    const link = { text: 'Mở trang quản trị', url: this.adminUrl('alerts') };
    const html = renderAlert(title, lines, link.url, this.shopUrl);
    const deliveries =
      outcome === 'sent'
        ? [
            this.chatDelivery('system', { title, lines, link }),
            ...(await this.emailsToAdmins({ subject: title, html, mailbox: 'general' }, unit)),
          ]
        : [];
    const row = await AdminNoticeModel.create(
      { ...notice, subject: title, message, recipients: deliveries.length },
      { transaction },
    );
    await this.addDeliveries(deliveries, 'admin_notification', row.id as number, unit);
    return outcome;
  }

  private adminUrl(page: string): string {
    return `${this.shopUrl}/admin/${page}`;
  }

  private chatDelivery(topic: Topic, message: IChatMessage): NewDelivery {
    return { channel: 'telegram', recipient: topic, subject: message.title, body: JSON.stringify(message) };
  }

  private async emailsToAdmins(
    { subject, html: body, mailbox }: { subject: string; html: string; mailbox: Mailbox },
    unit: ITransaction,
  ): Promise<NewDelivery[]> {
    const recipients = await this.identity.listAdminEmails(unit);
    return recipients.map((recipient) => ({ channel: 'email', recipient, subject, body, mailbox }));
  }

  private async addDeliveries(
    deliveries: readonly NewDelivery[],
    sourceType: DeliverySource,
    sourceId: number,
    unit: ITransaction,
  ): Promise<void> {
    await DeliveryModel.bulkCreate(
      deliveries.map(({ subject, ...delivery }) => ({
        ...delivery,
        subject: subject.slice(0, TITLE_LENGTH),
        sourceType,
        sourceId,
        scheduledAt: new Date(),
      })),
      { transaction: toSequelizeTransaction(unit) },
    );
  }
}
