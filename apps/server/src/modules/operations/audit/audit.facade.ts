import { Injectable } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import { addDays, businessDay } from '#common/domain/business-day.js';

const DAYS_AHEAD = 31;

/** What the worker may ask of audit. */
@Injectable()
export class AuditFacade {
  constructor(private readonly sequelize: Sequelize) {}

  /** The daily job: the logs have a table per month, which must exist before its first entry. */
  async prepareMonths(): Promise<void> {
    const today = businessDay(new Date());
    for (const day of [today, addDays(today, DAYS_AHEAD)])
      await this.sequelize.query('SELECT audit.ensure_partitions(CAST(:day AS date))', { replacements: { day } });
  }
}
