import { Injectable } from '@nestjs/common';
import { Op, QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IPage } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IClaimedDelivery,
  IDelivery,
  IDeliveryRepository,
  INewDelivery,
} from '../../../application/deliveries/delivery.repository.interface.js';
import {
  DELIVERY_CHANNELS,
  type DeliverySource,
  MAX_ATTEMPTS,
  SENDING_MINUTES,
} from '../../../domain/delivery.policy.js';
import { DeliveryModel } from './delivery.model.js';

const WITHOUT_BODY = { exclude: ['body'] };

const toDelivery = (row: DeliveryModel): IDelivery => ({
  id: row.id as number,
  channel: row.channel,
  sourceId: row.sourceId,
  recipient: row.recipient,
  recipientName: row.recipientName,
  subject: row.subject,
  status: row.status,
  attemptCount: row.attemptCount,
  lastError: row.lastError,
  sentAt: row.sentAt,
  createdAt: row.createdAt as Date,
});

const toClaimed = (row: DeliveryModel): IClaimedDelivery => ({
  id: row.id as number,
  channel: row.channel,
  recipient: row.recipient,
  subject: row.subject,
  body: row.body,
  mailbox: row.mailbox,
  attemptCount: row.attemptCount,
});

@Injectable()
export class DeliveryRepository implements IDeliveryRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async add(
    deliveries: readonly INewDelivery[],
    source: { readonly type: DeliverySource; readonly id: number },
    transaction: ITransaction,
  ): Promise<void> {
    await DeliveryModel.bulkCreate(
      deliveries.map((delivery) => ({
        ...delivery,
        sourceType: source.type,
        sourceId: source.id,
        scheduledAt: new Date(),
      })),
      { transaction: toSequelizeTransaction(transaction) },
    );
  }

  async claim(limit: number): Promise<IClaimedDelivery[]> {
    const rows = await this.sequelize.query(
      `UPDATE notifications.notification_delivery SET status = 'sending', attempt_count = attempt_count + 1,
              scheduled_at = now() + make_interval(mins => :minutes), updated_at = now()
        WHERE id IN (SELECT id FROM notifications.notification_delivery
                      WHERE status IN ('pending', 'failed', 'sending') AND attempt_count < :maxAttempts
                        AND scheduled_at <= now()
                      ORDER BY scheduled_at, id LIMIT :limit FOR UPDATE SKIP LOCKED)
        RETURNING *`,
      {
        replacements: { minutes: SENDING_MINUTES, maxAttempts: MAX_ATTEMPTS, limit },
        type: QueryTypes.SELECT,
        model: DeliveryModel,
        mapToModel: true,
      },
    );
    return rows.map(toClaimed);
  }

  async failAbandoned(reason: string): Promise<void> {
    await DeliveryModel.update(
      { status: 'failed', lastError: reason },
      { where: { status: 'sending', attemptCount: { [Op.gte]: MAX_ATTEMPTS }, scheduledAt: { [Op.lte]: new Date() } } },
    );
  }

  async list({ page, perPage, status }: Parameters<IDeliveryRepository['list']>[0]): Promise<IPage<IDelivery>> {
    const { rows, count: total } = await DeliveryModel.findAndCountAll({
      where: status ? { status } : {},
      attributes: WITHOUT_BODY,
      order: [['id', 'DESC']],
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    return { items: rows.map(toDelivery), page, perPage, total };
  }

  async listOf(sourceType: DeliverySource, sourceIds: readonly number[]): Promise<IDelivery[]> {
    const rows = await DeliveryModel.findAll({
      // Rows of the Zalo channel, which the shop removed, stay in the table.
      where: { sourceType, sourceId: [...sourceIds], channel: [...DELIVERY_CHANNELS] },
      attributes: WITHOUT_BODY,
      order: [['id', 'ASC']],
    });
    return rows.map(toDelivery);
  }

  async lock(id: number, unit: ITransaction): Promise<IDelivery | null> {
    const transaction = toSequelizeTransaction(unit);
    const row = await DeliveryModel.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    return row && toDelivery(row);
  }

  async update(
    id: number,
    change: Parameters<IDeliveryRepository['update']>[1],
    transaction?: ITransaction,
  ): Promise<void> {
    await DeliveryModel.update(change, {
      where: { id },
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
  }
}
