import { Injectable } from '@nestjs/common';
import { literal, Op, QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IPage } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IAdminAlert,
  IAdminAlertRepository,
  INewAdminAlert,
  SeenAlerts,
} from '../../../application/notices/admin-alert.repository.interface.js';
import type { AlertKind } from '../../../domain/alert.policy.js';
import { AdminAlertModel } from './admin-alert.model.js';
import { SETTLE_FINISHED_WORK } from './finished-work.sql.js';

const toAlert = (row: AdminAlertModel): IAdminAlert => ({
  id: row.id as number,
  kind: row.kind,
  orderId: row.orderId,
  dedupeKey: row.dedupeKey,
  title: row.title,
  content: row.content,
  page: row.page,
  status: row.status,
  resolvedByUserId: row.resolvedByUserId,
  createdAt: row.createdAt as Date,
});

@Injectable()
export class AdminAlertRepository implements IAdminAlertRepository {
  constructor(private readonly sequelize: Sequelize) {}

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
    const options = { transaction: toSequelizeTransaction(transaction) };
    await AdminAlertModel.update(change, { where: { id }, ...options });
    if (change.status === 'open')
      await this.sequelize.query('DELETE FROM notifications.admin_alert_seen WHERE alert_id = :id', {
        ...options,
        replacements: { id },
      });
  }

  async list({
    page,
    perPage,
    status,
    kinds,
  }: Parameters<IAdminAlertRepository['list']>[0]): Promise<IPage<IAdminAlert>> {
    const { rows, count: total } = await AdminAlertModel.findAndCountAll({
      where: { ...(status && { status }), ...(kinds && { kind: [...kinds] }) },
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

  async latestId(kinds: readonly AlertKind[]): Promise<number> {
    // `null` without any alert.
    return Number(await AdminAlertModel.max('id', { where: { kind: [...kinds] } }));
  }

  async listUnseen(userId: number, kinds: readonly AlertKind[], limit: number): Promise<IAdminAlert[]> {
    const rows = await AdminAlertModel.findAll({
      where: { [Op.and]: [{ status: 'open', kind: [...kinds] }, this.unseenBy(userId)] },
      order: [['id', 'DESC']],
      limit,
    });
    return rows.map(toAlert);
  }

  countUnseen(userId: number, kinds: readonly AlertKind[]): Promise<number> {
    return AdminAlertModel.count({
      where: { [Op.and]: [{ status: 'open', kind: [...kinds] }, this.unseenBy(userId)] },
    });
  }

  async seenAmong(userId: number, ids: readonly number[]): Promise<ReadonlySet<number>> {
    if (ids.length === 0) return new Set();
    const rows = await this.sequelize.query<{ alert_id: number }>(
      'SELECT alert_id FROM notifications.admin_alert_seen WHERE user_id = :userId AND alert_id IN (:ids)',
      { type: QueryTypes.SELECT, replacements: { userId, ids: [...ids] } },
    );
    return new Set(rows.map(({ alert_id: id }) => id));
  }

  async markSeen(userId: number, seen: SeenAlerts): Promise<void> {
    const isUpTo = 'upToId' in seen;
    await this.sequelize.query(
      `INSERT INTO notifications.admin_alert_seen (user_id, alert_id)
       SELECT :userId, id FROM notifications.admin_alert
        WHERE ${isUpTo ? `status = 'open' AND id <= :upToId` : 'id IN (:alertIds)'}
       ON CONFLICT DO NOTHING`,
      { replacements: { userId, ...(isUpTo ? seen : { alertIds: [...seen.alertIds] }) } },
    );
  }

  countOpen(kinds: readonly AlertKind[]): Promise<number> {
    return AdminAlertModel.count({ where: { status: 'open', kind: [...kinds] } });
  }

  async countOpenByKind(kinds: readonly AlertKind[]): Promise<ReadonlyMap<AlertKind, number>> {
    const groups = await AdminAlertModel.count({ where: { status: 'open', kind: [...kinds] }, group: ['kind'] });
    return new Map(groups.map(({ kind, count }) => [kind as AlertKind, count]));
  }

  async settleFinished(): Promise<number> {
    return (await this.sequelize.query(SETTLE_FINISHED_WORK, { type: QueryTypes.SELECT })).length;
  }

  private unseenBy(userId: number) {
    return literal(
      `NOT EXISTS (SELECT 1 FROM notifications.admin_alert_seen seen
                    WHERE seen.alert_id = "AdminAlertModel"."id" AND seen.user_id = ${this.sequelize.escape(userId)})`,
    );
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
