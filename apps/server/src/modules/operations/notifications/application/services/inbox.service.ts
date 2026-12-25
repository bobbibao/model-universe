import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { AdminAlertModel } from '../../infrastructure/persistence/admin-alert.model.js';
import { AdminNoticeModel } from '../../infrastructure/persistence/admin-notice.model.js';
import { LIVE_KINDS } from '../../domain/alert.policy.js';
import { CustomerNoticeModel } from '../../infrastructure/persistence/customer-notice.model.js';
import { DeliveriesService } from './deliveries.service.js';
import { LiveNoticesService } from './live-notices.service.js';
import type {
  AdminNoticeDto,
  AlertDto,
  CustomerNoticeDto,
  CustomerNoticePageDto,
  ListAlertsDto,
  ListNoticesDto,
  LiveAlertsResponseDto,
  LiveNoticesResponseDto,
  LiveStaffNewsDto,
  MessageStateDto,
  OrderMessagesDto,
} from '../../presentation/dto/notification.dto.js';

const LIVE_LIMIT = 20;
const LIST_ORDER: [string, string][] = [['id', 'DESC']];

const visibleTo = (userId: number) => ({
  userId,
  availableAt: { [Op.lte]: new Date() },
  cancelledAt: null,
});

const toCustomerNotice = (row: CustomerNoticeModel): CustomerNoticeDto => ({
  id: row.id as number,
  kind: row.kind,
  entityId: row.entityId,
  details: row.details,
  readAt: row.readAt?.toISOString() ?? null,
  createdAt: (row.createdAt as Date).toISOString(),
});

const toAlert = (row: AdminAlertModel, deliveries: MessageStateDto[] = []): AlertDto => ({
  id: row.id as number,
  kind: row.kind,
  orderId: row.orderId,
  title: row.title,
  content: row.content,
  status: row.status,
  resolvedByUserId: row.resolvedByUserId,
  createdAt: (row.createdAt as Date).toISOString(),
  deliveries,
});

/** What customers find in their inbox, and staff in the admin site. */
@Injectable()
export class InboxService {
  constructor(
    private readonly deliveries: DeliveriesService,
    private readonly live: LiveNoticesService,
  ) {}

  async listOfCustomer(userId: number, { page, perPage, isRead }: ListNoticesDto): Promise<CustomerNoticePageDto> {
    const visible = visibleTo(userId);
    const [{ rows, count: total }, unreadCount] = await Promise.all([
      CustomerNoticeModel.findAndCountAll({
        where: isRead === undefined ? visible : { ...visible, readAt: isRead ? { [Op.ne]: null } : null },
        order: LIST_ORDER,
        limit: perPage,
        offset: (page - 1) * perPage,
      }),
      CustomerNoticeModel.count({ where: { ...visible, readAt: null } }),
    ]);
    return { items: rows.map(toCustomerNotice), page, perPage, total, unreadCount };
  }

  /** The notices since the last one a page knows, and how many are unread. */
  async readNews(userId: number, after: number | undefined): Promise<LiveNoticesResponseDto> {
    const visible = visibleTo(userId);
    const [newest, unreadCount] = await Promise.all([
      CustomerNoticeModel.max<number | null, CustomerNoticeModel>('id', { where: visible }),
      CustomerNoticeModel.count({ where: { ...visible, readAt: null } }),
    ]);
    const latestId = Math.max(newest ?? 0, after ?? 0);
    if (after === undefined || latestId === after) return { latestId, unreadCount, notices: [] };
    const rows = await CustomerNoticeModel.findAll({
      where: { ...visible, id: { [Op.gt]: after, [Op.lte]: latestId } },
      order: LIST_ORDER,
      limit: LIVE_LIMIT,
    });
    return { latestId, unreadCount, notices: rows.map(toCustomerNotice) };
  }

  async markAllRead(userId: number): Promise<void> {
    await CustomerNoticeModel.update({ readAt: new Date() }, { where: { ...visibleTo(userId), readAt: null } });
  }

  async markRead(noticeId: number, userId: number): Promise<CustomerNoticeDto> {
    const row = await CustomerNoticeModel.findOne({ where: { ...visibleTo(userId), id: noticeId } });
    if (!row) throw new NotFoundError('The notice was not found.');
    return toCustomerNotice(row.readAt ? row : await row.update({ readAt: new Date() }));
  }

  async listAlerts({ page, perPage, status }: ListAlertsDto): Promise<IPage<AlertDto>> {
    const { rows, count: total } = await AdminAlertModel.findAndCountAll({
      where: status ? { status } : {},
      order: LIST_ORDER,
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    return { items: await this.withStates(rows), page, perPage, total };
  }

  /** The alerts about orders since the last one a page showed. */
  async listLiveAlerts(after: number | undefined): Promise<LiveAlertsResponseDto> {
    // `null` without any alert. Read first: an alert that is added meanwhile comes next time.
    const newest = Number(await AdminAlertModel.max('id'));
    if (after === undefined) return { latestId: newest, alerts: [] };
    const rows = await AdminAlertModel.findAll({
      where: { id: { [Op.gt]: after, [Op.lte]: newest }, kind: LIVE_KINDS },
      order: [['id', 'ASC']],
      limit: LIVE_LIMIT,
    });
    const isFull = rows.length === LIVE_LIMIT;
    return {
      latestId: isFull ? (rows.at(-1)?.id as number) : Math.max(newest, after),
      alerts: rows.map((row) => {
        const { id, kind, orderId, title, content, createdAt } = toAlert(row);
        return { id, kind, orderId, title, summary: content.split('\n')[0] ?? '', createdAt };
      }),
    };
  }

  async readStaffNews(after: number | undefined): Promise<LiveStaffNewsDto> {
    const [news, openCount] = await Promise.all([
      this.listLiveAlerts(after),
      AdminAlertModel.count({ where: { status: 'open' } }),
    ]);
    return { ...news, openCount };
  }

  async resolveAlert(alertId: number, actorUserId: number): Promise<AlertDto> {
    const row = await AdminAlertModel.findByPk(alertId);
    if (!row) throw new NotFoundError('The alert was not found.');
    await AdminAlertModel.update(
      { status: 'resolved', resolvedByUserId: actorUserId },
      { where: { id: alertId, status: 'open' } },
    );
    this.live.announce('staff');
    const [alert] = await this.withStates([await row.reload()]);
    return alert ?? toAlert(row);
  }

  async listAdminNotices({ page, perPage }: IPageRequest): Promise<IPage<AdminNoticeDto>> {
    const { rows, count: total } = await AdminNoticeModel.findAndCountAll({
      order: LIST_ORDER,
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    const ids = rows.map((row) => row.id as number);
    const states = await this.deliveries.statesOf('admin_notification', ids);
    const items = rows.map((row) => ({
      id: row.id as number,
      subject: row.subject,
      message: row.message,
      severity: row.severity,
      createdAt: (row.createdAt as Date).toISOString(),
      deliveries: states.get(row.id as number) ?? [],
    }));
    return { items, page, perPage, total };
  }

  /** Everything the shop and the customer heard about an order. */
  async listOfOrder(orderId: number): Promise<OrderMessagesDto> {
    const [alerts, notices] = await Promise.all([
      AdminAlertModel.findAll({ where: { orderId }, order: [['id', 'ASC']] }),
      CustomerNoticeModel.findAll({
        where: { entityId: orderId, kind: { [Op.startsWith]: 'order_' } },
        order: [['id', 'ASC']],
      }),
    ]);
    const ids = notices.map((row) => row.id as number);
    const states = await this.deliveries.statesOf('customer_notification', ids);
    const customerNotices = notices.map((row) => ({
      ...toCustomerNotice(row),
      deliveries: states.get(row.id as number) ?? [],
    }));
    return { alerts: await this.withStates(alerts), customerNotices };
  }

  private async withStates(rows: readonly AdminAlertModel[]): Promise<AlertDto[]> {
    const ids = rows.map((row) => row.id as number);
    const states = await this.deliveries.statesOf('admin_alert', ids);
    return rows.map((row) => toAlert(row, states.get(row.id as number)));
  }
}
