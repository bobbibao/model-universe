import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IAdminNoticeRecord,
  IAdminNoticeRepository,
  INewAdminNotice,
} from '../../../application/notices/ports/admin-notice.repository.interface.js';
import { AdminNoticeModel } from './admin-notice.model.js';

const NOTICE_LOCK = 836_211;

const toNotice = ({ id, subject, message, severity, createdAt }: AdminNoticeModel): IAdminNoticeRecord => ({
  id: id as number,
  subject,
  message,
  severity,
  createdAt: createdAt as Date,
});

@Injectable()
export class SequelizeAdminNoticeRepository implements IAdminNoticeRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async lockSentKeys(since: Date, unit: ITransaction): Promise<(string | null)[]> {
    const transaction = toSequelizeTransaction(unit);
    await this.sequelize.query('SELECT pg_advisory_xact_lock(:lock)', {
      replacements: { lock: NOTICE_LOCK },
      transaction,
    });
    const rows = await AdminNoticeModel.findAll({
      attributes: ['dedupeKey'],
      where: { createdAt: { [Op.gte]: since }, recipients: { [Op.gt]: 0 } },
      transaction,
    });
    return rows.map(({ dedupeKey }) => dedupeKey);
  }

  async add(notice: INewAdminNotice, transaction: ITransaction): Promise<number> {
    const row = await AdminNoticeModel.create({ ...notice }, { transaction: toSequelizeTransaction(transaction) });
    return row.id as number;
  }

  async list({ page, perPage }: IPageRequest): Promise<IPage<IAdminNoticeRecord>> {
    const { rows, count: total } = await AdminNoticeModel.findAndCountAll({
      order: [['id', 'DESC']],
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    return { items: rows.map(toNotice), page, perPage, total };
  }
}
