import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { businessDay, businessTime } from '#common/domain/business-day.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IAdminNotices } from '../../application/ports/admin-notices.interface.js';
import type { INotice } from '../../domain/agent-request.js';

const NOTICES_PER_DAY = 20;

/**
 * Until there is a notifications module, a notice is kept in its table with 0 recipients: written down, and not sent to
 * anybody yet.
 */
@Injectable()
export class SequelizeAdminNotices implements IAdminNotices {
  constructor(private readonly sequelize: Sequelize) {}

  async add(notice: INotice, transaction: ITransaction): Promise<string | null> {
    const { count, isKnown } = await this.today(notice, transaction);
    if (isKnown) return 'already sent today';
    if (count >= NOTICES_PER_DAY) return `not sent: ${NOTICES_PER_DAY} notifications today already`;
    await this.keep(notice, transaction);
    return null;
  }

  addProtective(notice: INotice, transaction: ITransaction): Promise<void> {
    return this.keep(notice, transaction);
  }

  private async today({ dedupeKey }: INotice, transaction: ITransaction) {
    const [today] = await this.sequelize.query<{ readonly count: number; readonly isKnown: boolean }>(
      `SELECT count(*)::int AS count, coalesce(bool_or(dedupe_key = :dedupeKey), false) AS "isKnown"
         FROM notifications.admin_notification WHERE created_at >= :since`,
      {
        replacements: { dedupeKey, since: businessTime(businessDay(new Date())) },
        type: QueryTypes.SELECT,
        transaction: toSequelizeTransaction(transaction),
      },
    );
    return today ?? { count: 0, isKnown: false };
  }

  private async keep({ subject, message, severity, dedupeKey }: INotice, transaction: ITransaction): Promise<void> {
    await this.sequelize.query(
      `INSERT INTO notifications.admin_notification (subject, message, severity, dedupe_key, created_at)
       VALUES (:subject, :message, :severity, left(:dedupeKey, 255), now())`,
      {
        replacements: { subject, message, severity, dedupeKey },
        transaction: toSequelizeTransaction(transaction),
      },
    );
  }
}
