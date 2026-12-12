import { Op, Transaction } from 'sequelize';
import DatabaseProvider from '../database/Database.Provider';
import CommerceNotificationModel from '../database/client/models/CommerceNotification.Model';
import AdminAlertModel, { type AdminAlertKind } from '../database/client/models/AdminAlert.Model';
import NotificationDeliveryModel from '../database/client/models/NotificationDelivery.Model';
import UserModel from '../database/internal/models/User.Model';
import HttpError from '../../../shared/server/utils/HttpError';
import Logger from '../../../shared/server/utils/logger';
import MailService, { type MailCategory } from './MailService';
import {
  sendTelegram,
  telegramChatId,
  telegramConfigured,
  telegramPayload,
  type TelegramTopic,
} from './delivery/TelegramClient';
import { adminOrderUrl } from './delivery/Messages';
import { sendZaloText, sendZns, zaloMode, zaloRecipients, znsEnabled, znsPhone } from './delivery/ZaloClient';

export const MAX_DELIVERY_ATTEMPTS = 3;

export interface CustomerMessage {
  availableAt?: Date;
  userId: number | null;
  kind: string;
  entityId: number;
  // One notification per key: a repeated event (webhook retry, double click) never notifies twice.
  dedupeKey: string;
  details: Record<string, unknown>;
  email?: { subject: string; body: string } | null;
  // A Zalo ZNS message to the customer's phone (shipping updates), when ZNS is configured.
  zns?: { phone: string; event: string; orderCode: string; trackingNumber: string; statusText: string } | null;
}

export interface AdminMessage {
  kind: AdminAlertKind;
  orderId: number | null;
  dedupeKey: string;
  title: string;
  content: string;
  // Where the Telegram button leads when the alert is not about an order (an admin page).
  link?: { text: string; url: string };
}

// Every admin alert also goes to Telegram, to the group of its topic (owner requests 2026-12-02 and 2026-12-12).
export const ALERT_TOPICS: Record<AdminAlertKind, TelegramTopic> = {
  order_placed: 'orders',
  confirmation_overdue: 'orders',
  cancel_requested: 'orders',
  shipment_created: 'shipping',
  shipment_failed: 'shipping',
  delivery_failed: 'shipping',
  pack_discrepancy: 'shipping',
  meeting_change_requested: 'shipping',
  meeting_order_deposited: 'payments',
  cod_order_deposited: 'payments',
  payment_problem: 'payments',
  refund_due: 'payments',
  contact_received: 'requests',
  service_condition_proposal: 'requests',
  buyback_requested: 'requests',
  pawn_requested: 'requests',
  partner_listing_submitted: 'requests',
  return_requested: 'requests',
  review_posted: 'requests',
  reservation_placed: 'requests',
  promotion_reconciliation: 'system',
};
// The alerts the admin's live pop-ups show (the orders topic).
export const TELEGRAM_KINDS = (Object.keys(ALERT_TOPICS) as AdminAlertKind[]).filter(
  (kind) => ALERT_TOPICS[kind] === 'orders',
);

// The website inbox (always), the customer's email and the shop's Zalo/admin alerts. Rows are created inside the
// business transaction, so a rolled-back change notifies nobody; messages go out after it commits (`dispatch`), and
// failures are retried a few times by the background job without touching the order.
export default class NotificationDispatchService {
  private mail = new MailService();

  async notifyCustomer(message: CustomerMessage, transaction?: Transaction) {
    // Walk-in customers have no website inbox. Never attribute their messages to the selling staff account.
    if (!message.userId) return;
    const [row, created] = await CommerceNotificationModel.findOrCreate({
      where: { dedupeKey: message.dedupeKey },
      defaults: {
        dedupeKey: message.dedupeKey,
        userId: message.userId,
        kind: message.kind,
        entityId: message.entityId,
        details: message.details,
        availableAt: message.availableAt || new Date(),
      },
      transaction,
    });
    if (!created) return row;
    const phone = message.zns && znsEnabled() ? znsPhone(message.zns.phone) : null;
    if (phone && message.zns)
      await NotificationDeliveryModel.create(
        {
          channel: 'zns',
          scheduledAt: message.availableAt || new Date(),
          sourceType: 'customer_notification',
          sourceId: row.id,
          recipient: phone,
          subject: `${message.zns.orderCode}:${message.zns.event}`,
          body: JSON.stringify({
            order_code: message.zns.orderCode,
            tracking_code: message.zns.trackingNumber,
            status: message.zns.statusText,
          }),
        },
        { transaction },
      );
    // `email: null` means website only: recorded as skipped so the email bridge (CommerceEmailService) does not send a
    // generic email for it. Leaving `email` out keeps the bridge's generic email.
    if (message.email === null) {
      await NotificationDeliveryModel.create(
        {
          channel: 'email',
          scheduledAt: message.availableAt || new Date(),
          sourceType: 'customer_notification',
          sourceId: row.id,
          recipient: '-',
          subject: message.kind,
          body: '',
          status: 'skipped',
          lastError: 'Website only',
        },
        { transaction },
      );
      return row;
    }
    if (!message.email) return row;
    // Only the account owner's own address; a customer without one still has the website notification.
    const user = await UserModel.findByPk(message.userId, { attributes: ['email', 'isActive'], transaction });
    if (user?.isActive && user.email)
      await NotificationDeliveryModel.create(
        {
          channel: 'email',
          scheduledAt: message.availableAt || new Date(),
          sourceType: 'customer_notification',
          sourceId: row.id,
          recipient: user.email,
          subject: message.email.subject,
          body: message.email.body,
        },
        { transaction },
      );
    return row;
  }

  async alertAdmins(message: AdminMessage, transaction?: Transaction) {
    const { link: pageLink, ...fields } = message;
    const [alert, created] = await AdminAlertModel.findOrCreate({
      where: { dedupeKey: message.dedupeKey },
      defaults: { ...fields, status: 'open' },
      transaction,
    });
    if (!created) return alert;
    // Telegram, in the topic's group, with a button that opens the order (or the page) in the admin.
    const topic = ALERT_TOPICS[message.kind] ?? 'system';
    if (telegramConfigured(topic)) {
      const chatId = telegramChatId(topic);
      const lines = message.content.split('\n').filter((line) => line && !line.startsWith('Xem đơn:'));
      const link = message.orderId ? { text: 'Mở đơn hàng', url: adminOrderUrl(message.orderId) } : pageLink;
      await NotificationDeliveryModel.create(
        {
          channel: 'telegram',
          scheduledAt: new Date(),
          sourceType: 'admin_alert',
          sourceId: alert.id,
          recipient: chatId,
          subject: message.title,
          body: JSON.stringify(telegramPayload(chatId, message.title, lines, link)),
        },
        { transaction },
      );
    }
    const recipients = zaloMode() === 'live' ? zaloRecipients() : ['admin-alert-list'];
    for (const recipient of recipients)
      await NotificationDeliveryModel.create(
        {
          channel: 'zalo',
          scheduledAt: new Date(),
          sourceType: 'admin_alert',
          sourceId: alert.id,
          recipient,
          subject: message.title,
          body: `${message.title}\n${message.content}`,
        },
        { transaction },
      );
    return alert;
  }

  // Sends pending deliveries (and retries failed ones). Safe to run concurrently: each row is claimed with SKIP LOCKED.
  async dispatch(limit = 50) {
    let processed = 0;
    const db = NotificationDeliveryModel.sequelize || DatabaseProvider.getInstance();
    for (let index = 0; index < limit; index++) {
      const claimed = await db.transaction(async (transaction) => {
        const row = await NotificationDeliveryModel.findOne({
          where: {
            scheduledAt: { [Op.lte]: new Date() },
            [Op.or]: [{ status: 'pending' }, { status: 'failed', attemptCount: { [Op.lt]: MAX_DELIVERY_ATTEMPTS } }],
          },
          order: [['id', 'ASC']],
          transaction,
          lock: transaction.LOCK.UPDATE,
          skipLocked: true,
        });
        if (!row) return false;
        await this.send(row, transaction);
        return true;
      });
      if (!claimed) break;
      processed++;
    }
    return processed;
  }

  private async send(row: NotificationDeliveryModel, transaction: Transaction) {
    // Order emails (the customer's order and refund notices, staff alerts about an order) come from the orders mailbox.
    let category: MailCategory = 'general';
    if (row.sourceType === 'customer_notification') {
      const notice = await CommerceNotificationModel.findByPk(row.sourceId, { transaction });
      if (
        notice?.cancelledAt ||
        (notice?.kind === 'pawn_due' && new Date(String(notice.details.dueAt)) <= new Date())
      ) {
        await row.update({ status: 'cancelled' }, { transaction });
        return;
      }
      if (notice && /^(order_|refund_)/.test(notice.kind)) category = 'orders';
    } else if (row.channel === 'email' && row.sourceType === 'admin_alert') {
      const alert = await AdminAlertModel.findByPk(row.sourceId, { attributes: ['orderId'], transaction });
      if (alert?.orderId) category = 'orders';
    }
    const attemptCount = row.attemptCount + 1;
    try {
      if (row.channel === 'email') {
        const providerMessageId = await this.mail.sendTransactional(
          row.recipient,
          row.subject,
          row.body,
          undefined,
          category,
        );
        await row.update(
          providerMessageId
            ? { status: 'sent', attemptCount, providerMessageId, sentAt: new Date(), lastError: null }
            : { status: 'skipped', attemptCount, lastError: 'SMTP is not configured: logged only' },
          { transaction },
        );
        return;
      }
      const result =
        row.channel === 'telegram'
          ? await sendTelegram(JSON.parse(row.body) as Record<string, unknown>)
          : row.channel === 'zns'
          ? await sendZns(row.recipient, JSON.parse(row.body) as Record<string, string>, `delivery-${row.id}`)
          : await sendZaloText(row.recipient, row.body);
      await row.update(
        {
          status: result.status,
          attemptCount,
          providerMessageId: result.providerMessageId ?? null,
          lastError: result.error ?? null,
          sentAt: result.status === 'sent' ? new Date() : null,
        },
        { transaction },
      );
    } catch (error) {
      Logger.ERROR(`Notification delivery ${row.id} failed:`, error);
      await row.update(
        { status: 'failed', attemptCount, lastError: String((error as Error).message || error).slice(0, 1000) },
        { transaction },
      );
    }
  }

  // Fire-and-forget after a committed change; the background job picks up anything left.
  dispatchSoon() {
    if (process.env.DISABLE_BACKGROUND_JOBS === 'true') return;
    void this.dispatch().catch((error) => Logger.ERROR('Notification dispatch failed:', error));
  }

  async listAlerts(status: 'open' | 'resolved' | 'all' = 'open') {
    const alerts = await AdminAlertModel.findAll({
      where: status === 'all' ? {} : { status },
      order: [['id', 'DESC']],
      limit: 100,
    });
    const deliveries = await NotificationDeliveryModel.findAll({
      where: { sourceType: 'admin_alert', sourceId: { [Op.in]: alerts.map((alert) => alert.id) } },
      attributes: { exclude: ['body'] },
      order: [['id', 'ASC']],
    });
    return alerts.map((alert) => ({
      ...alert.get({ plain: true }),
      deliveries: deliveries.filter((delivery) => delivery.sourceId === alert.id),
    }));
  }

  async resolveAlert(id: number, actorUserId: number) {
    const alert = await AdminAlertModel.findByPk(id);
    if (!alert) throw HttpError.notFound();
    if (alert.status !== 'resolved') await alert.update({ status: 'resolved', resolvedByUserId: actorUserId });
    return alert;
  }

  // Staff retry of a failed delivery, outside the automatic attempt limit.
  async retryDelivery(id: number) {
    const row = await NotificationDeliveryModel.findByPk(id);
    if (!row) throw HttpError.notFound();
    if (row.status === 'sent') throw HttpError.conflict('This message was already delivered.');
    await row.update({ status: 'pending', attemptCount: 0 });
    await this.dispatch(5);
    return row.reload();
  }

  async listForOrder(orderId: number) {
    const [alerts, notifications] = await Promise.all([
      AdminAlertModel.findAll({ where: { orderId }, order: [['id', 'ASC']] }),
      CommerceNotificationModel.findAll({
        where: { entityId: orderId, kind: { [Op.like]: 'order_%' } },
        order: [['id', 'ASC']],
      }),
    ]);
    const deliveries = await NotificationDeliveryModel.findAll({
      where: {
        [Op.or]: [
          { sourceType: 'admin_alert', sourceId: { [Op.in]: alerts.map((row) => row.id) } },
          { sourceType: 'customer_notification', sourceId: { [Op.in]: notifications.map((row) => row.id) } },
        ],
      },
      attributes: { exclude: ['body'] },
      order: [['id', 'ASC']],
    });
    return { alerts, notifications, deliveries };
  }
}
