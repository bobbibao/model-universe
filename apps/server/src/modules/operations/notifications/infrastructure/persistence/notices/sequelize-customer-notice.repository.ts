import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type { IPage } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  ICustomerNoticeRecord,
  ICustomerNoticeRepository,
  INewCustomerNotice,
} from '../../../application/notices/ports/customer-notice.repository.interface.js';
import { CustomerNoticeModel } from './customer-notice.model.js';

const visibleTo = (userId: number) => ({
  userId,
  availableAt: { [Op.lte]: new Date() },
  cancelledAt: null,
});

const toRecord = ({ id, kind, entityId, details, readAt, createdAt }: CustomerNoticeModel): ICustomerNoticeRecord => ({
  id: id as number,
  kind,
  entityId,
  details,
  readAt,
  createdAt: createdAt as Date,
});

@Injectable()
export class SequelizeCustomerNoticeRepository implements ICustomerNoticeRepository {
  async add({ isShown, ...notice }: INewCustomerNotice, transaction: ITransaction): Promise<number | null> {
    const now = new Date();
    const [row, isNew] = await CustomerNoticeModel.findOrCreate({
      where: { dedupeKey: notice.dedupeKey },
      defaults: { ...notice, availableAt: now, cancelledAt: isShown ? null : now },
      transaction: toSequelizeTransaction(transaction),
    });
    return isNew ? (row.id as number) : null;
  }

  async list(
    userId: number,
    { page, perPage, isRead }: Parameters<ICustomerNoticeRepository['list']>[1],
  ): Promise<IPage<ICustomerNoticeRecord>> {
    const visible = visibleTo(userId);
    const { rows, count: total } = await CustomerNoticeModel.findAndCountAll({
      where: isRead === undefined ? visible : { ...visible, readAt: isRead ? { [Op.ne]: null } : null },
      order: [['id', 'DESC']],
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    return { items: rows.map(toRecord), page, perPage, total };
  }

  async listBetween(userId: number, after: number, upTo: number, limit: number): Promise<ICustomerNoticeRecord[]> {
    const rows = await CustomerNoticeModel.findAll({
      where: { ...visibleTo(userId), id: { [Op.gt]: after, [Op.lte]: upTo } },
      order: [['id', 'DESC']],
      limit,
    });
    return rows.map(toRecord);
  }

  async latestId(userId: number): Promise<number> {
    const newest = await CustomerNoticeModel.max<number | null, CustomerNoticeModel>('id', {
      where: visibleTo(userId),
    });
    return newest ?? 0;
  }

  countUnread(userId: number): Promise<number> {
    return CustomerNoticeModel.count({ where: { ...visibleTo(userId), readAt: null } });
  }

  async find(id: number, userId: number): Promise<ICustomerNoticeRecord | null> {
    const row = await CustomerNoticeModel.findOne({ where: { ...visibleTo(userId), id } });
    return row && toRecord(row);
  }

  async markRead(id: number, at: Date): Promise<void> {
    await CustomerNoticeModel.update({ readAt: at }, { where: { id } });
  }

  async markAllRead(userId: number, at: Date): Promise<void> {
    await CustomerNoticeModel.update({ readAt: at }, { where: { ...visibleTo(userId), readAt: null } });
  }

  async listOfOrder(orderId: number): Promise<ICustomerNoticeRecord[]> {
    const rows = await CustomerNoticeModel.findAll({
      where: { entityId: orderId, kind: { [Op.startsWith]: 'order_' } },
      order: [['id', 'ASC']],
    });
    return rows.map(toRecord);
  }
}
