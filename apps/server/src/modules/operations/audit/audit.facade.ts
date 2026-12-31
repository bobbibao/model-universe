import { Injectable } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import { addDays, businessDay } from '#common/domain/business-day.js';
import type { AuditEventDto } from './dto/audit-event.dto.js';
import { AuditEventsService } from './services/audit-events.service.js';

const DAYS_AHEAD = 31;

/** What other modules and the worker may ask of audit. */
@Injectable()
export class AuditFacade {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly events: AuditEventsService,
  ) {}

  /** What people did to one record, the latest first. */
  listOf(
    { entityType, entityId }: { readonly entityType: string; readonly entityId: number },
    page: IPageRequest,
  ): Promise<IPage<AuditEventDto>> {
    return this.events.list({ ...page, entityType, entityId: String(entityId) });
  }

  /** The daily job: the logs have a table per month, which must exist before its first entry. */
  async prepareMonths(): Promise<void> {
    const today = businessDay(new Date());
    for (const day of [today, addDays(today, DAYS_AHEAD)])
      await this.sequelize.query('SELECT audit.ensure_partitions(CAST(:day AS date))', { replacements: { day } });
  }
}
