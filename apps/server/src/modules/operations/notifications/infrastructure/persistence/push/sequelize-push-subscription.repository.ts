import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IPushTarget } from '../../../application/push/ports/push-sender.interface.js';
import type { IPushSubscriptionRepository } from '../../../application/push/ports/push-subscription.repository.interface.js';
import { PushSubscriptionModel } from './push-subscription.model.js';

const idOf = (row: PushSubscriptionModel): number => row.id as number;

@Injectable()
export class SequelizePushSubscriptionRepository implements IPushSubscriptionRepository {
  async find(id: number): Promise<IPushTarget | null> {
    const row = await PushSubscriptionModel.findByPk(id);
    return row && { endpoint: row.endpoint, publicKey: row.publicKey, authSecret: row.authSecret };
  }

  async listIds(userId: number, transaction: ITransaction): Promise<number[]> {
    const rows = await PushSubscriptionModel.findAll({
      attributes: ['id'],
      where: { userId },
      transaction: toSequelizeTransaction(transaction),
    });
    return rows.map(idOf);
  }

  async save(userId: number, target: IPushTarget): Promise<void> {
    await PushSubscriptionModel.upsert({ userId, ...target }, { conflictFields: ['endpoint'] });
  }

  async keepNewest(userId: number, count: number): Promise<void> {
    const rows = await PushSubscriptionModel.findAll({
      attributes: ['id'],
      where: { userId },
      order: [['id', 'DESC']],
      offset: count,
    });
    await PushSubscriptionModel.destroy({ where: { id: rows.map(idOf) } });
  }

  async remove(id: number): Promise<void> {
    await PushSubscriptionModel.destroy({ where: { id } });
  }

  async removeByEndpoint(userId: number, endpoint: string): Promise<void> {
    await PushSubscriptionModel.destroy({ where: { userId, endpoint } });
  }
}
