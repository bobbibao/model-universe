import { Injectable } from '@nestjs/common';
import { Op, QueryTypes, type WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { IPage } from '#common/application/page.interface.js';
import { addDays, businessTime } from '#common/domain/business-day.js';
import { containsPattern } from '#database/folded-search.js';
import { IdentityFacade } from '../../../customers/identity/index.js';
import type { AuditCheckDto, AuditEventDto, ListAuditEventsDto } from '../dto/audit-event.dto.js';
import { AuditEventModel } from '../models/audit-event.model.js';

type AuditFilter = Omit<ListAuditEventsDto, 'page' | 'perPage'>;

const toWhere = ({
  action,
  entityType,
  entityId,
  actorUserId,
  outcome,
  isByApplication,
  from,
  to,
}: AuditFilter): WhereOptions => ({
  [Op.and]: [
    action === undefined ? {} : { action: { [Op.iLike]: containsPattern(action) } },
    entityType === undefined ? {} : { entityType },
    entityId === undefined ? {} : { entityId },
    actorUserId === undefined ? {} : { actorUserId },
    outcome === undefined ? {} : { outcome },
    isByApplication === undefined ? {} : { application: { [isByApplication ? Op.ne : Op.is]: null } },
    from === undefined ? {} : { occurredAt: { [Op.gte]: businessTime(from) } },
    to === undefined ? {} : { occurredAt: { [Op.lt]: businessTime(addDays(to, 1)) } },
  ],
});

/** Who did what. The log is written by the use cases, through `IAuditLog`; here it is only read. */
@Injectable()
export class AuditEventsService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly identity: IdentityFacade,
  ) {}

  /** The latest first. */
  async list({ page, perPage, ...filter }: ListAuditEventsDto): Promise<IPage<AuditEventDto>> {
    const { rows, count: total } = await AuditEventModel.findAndCountAll({
      where: toWhere(filter),
      order: [['id', 'DESC']],
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    const names = await this.identity.namesOf(rows.flatMap(({ actorUserId }) => actorUserId ?? []));
    const items = rows.map((row) => ({
      id: Number(row.id),
      occurredAt: row.occurredAt.toISOString(),
      actorType: row.actorType,
      actorUserId: row.actorUserId,
      actorName: row.actorUserId === null ? null : (names.get(row.actorUserId) ?? null),
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      outcome: row.outcome,
      reason: row.reason,
      details: row.diff,
      requestId: row.requestId,
      application: row.application,
    }));
    return { items, page, perPage, total };
  }

  /** Computes both chains again: a row somebody changed or deleted behind the back of the triggers shows up here. */
  async check(): Promise<AuditCheckDto> {
    const [events, incidents] = await Promise.all([
      this.firstBroken('audit.audit_event'),
      this.firstBroken('audit.incident'),
    ]);
    return { events, incidents };
  }

  private async firstBroken(chain: string): Promise<AuditCheckDto['events']> {
    const [broken] = await this.sequelize.query<{ id: number; occurredAt: Date }>(
      `SELECT id::float8 AS id, occurred_at AS "occurredAt" FROM audit.verify_chain(CAST(:chain AS regclass))`,
      { replacements: { chain }, type: QueryTypes.SELECT },
    );
    return broken ? { id: broken.id, occurredAt: broken.occurredAt.toISOString() } : null;
  }
}
