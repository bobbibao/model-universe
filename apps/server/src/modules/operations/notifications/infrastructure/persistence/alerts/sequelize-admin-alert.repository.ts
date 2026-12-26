import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import type { IPage } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IAdminAlert,
  IAdminAlertRepository,
  INewAdminAlert,
} from '../../../application/alerts/ports/admin-alert.repository.interface.js';
import type { AlertKind } from '../../../domain/alerts/alert.policy.js';
import { AdminAlertModel } from './admin-alert.model.js';

const toAlert = (row: AdminAlertModel): IAdminAlert => ({
  id: row.id as number,
  kind: row.kind,
  orderId: row.orderId,
  dedupeKey: row.dedupeKey,
  title: row.title,
  content: row.content,
  status: row.status,
  resolvedByUserId: row.resolvedByUserId,
  createdAt: row.createdAt as Date,
});

@Injectable()
export class SequelizeAdminAlertRepository implements IAdminAlertRepository {
  async add(alert: INewAdminAlert, transaction: ITransaction): Promise<number | null> {
    const [row, isNew] = await AdminAlertModel.findOrCreate({
      where: { dedupeKey: alert.dedupeKey },
      defaults: { ...alert },
      transaction: toSequelizeTransaction(transaction),
    });
    return isNew ? (row.id as number) : null;
  }

  async listOfKind(kind: AlertKind, transaction: ITransaction): Promise<IAdminAlert[]> {
    const rows = await AdminAlertModel.findAll({
      where: { kind },
      order: [['id', 'ASC']],
      transaction: toSequelizeTransaction(transaction),
    });
    return rows.map(toAlert);
  }

  async update(
    id: number,
    change: Parameters<IAdminAlertRepository['update']>[1],
    transaction: ITransaction,
  ): Promise<void> {
    await AdminAlertModel.update(change, { where: { id }, transaction: toSequelizeTransaction(transaction) });
  }

  async list({ page, perPage, status }: Parameters<IAdminAlertRepository['list']>[0]): Promise<IPage<IAdminAlert>> {
    const { rows, count: total } = await AdminAlertModel.findAndCountAll({
      where: status ? { status } : {},
      order: [['id', 'DESC']],
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    return { items: rows.map(toAlert), page, perPage, total };
  }

  async listBetween(kinds: readonly AlertKind[], after: number, upTo: number, limit: number): Promise<IAdminAlert[]> {
    const rows = await AdminAlertModel.findAll({
      where: { id: { [Op.gt]: after, [Op.lte]: upTo }, kind: [...kinds] },
      order: [['id', 'ASC']],
      limit,
    });
    return rows.map(toAlert);
  }

  async listOfOrder(orderId: number): Promise<IAdminAlert[]> {
    return (await AdminAlertModel.findAll({ where: { orderId }, order: [['id', 'ASC']] })).map(toAlert);
  }

  async latestId(): Promise<number> {
    // `null` without any alert.
    return Number(await AdminAlertModel.max('id'));
  }

  countOpen(): Promise<number> {
    return AdminAlertModel.count({ where: { status: 'open' } });
  }

  async resolve(id: number, actorUserId: number): Promise<IAdminAlert | null> {
    const row = await AdminAlertModel.findByPk(id);
    if (!row) return null;
    await AdminAlertModel.update(
      { status: 'resolved', resolvedByUserId: actorUserId },
      { where: { id, status: 'open' } },
    );
    return toAlert(await row.reload());
  }
}
