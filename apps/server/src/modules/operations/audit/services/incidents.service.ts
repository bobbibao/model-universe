import { Inject, Injectable } from '@nestjs/common';
import { literal, Op } from 'sequelize';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { IncidentGroupModel, type IncidentStatus } from '../models/incident-group.model.js';
import type { IncidentDto, IncidentGroupDto, ListIncidentsDto } from '../dto/incident.dto.js';
import { IncidentModel } from '../models/incident.model.js';

const toIncident = (row: IncidentModel): IncidentDto => ({
  ...row.details,
  reference: row.referenceCode,
  occurredAt: row.occurredAt.toISOString(),
  requestId: row.requestId,
});

/** Technical failures people ran into, for the staff who fix them. */
@Injectable()
export class IncidentsService {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
  ) {}

  /** Each kind of failure once with its latest case, the last seen first. */
  async list({ page, perPage, status, reference }: ListIncidentsDto): Promise<IPage<IncidentGroupDto>> {
    const quoted =
      reference === undefined
        ? null
        : await IncidentModel.findAll({ attributes: ['fingerprint'], where: { referenceCode: reference } });
    const { rows, count: total } = await IncidentGroupModel.findAndCountAll({
      where: {
        ...(status && { status }),
        ...(quoted && { fingerprint: quoted.map(({ fingerprint }) => fingerprint) }),
      },
      order: [
        ['lastSeenAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    return { items: await this.withLatest(rows), page, perPage, total };
  }

  /** Every case of one kind, the latest first. */
  async listCases(groupId: number, { page, perPage }: IPageRequest): Promise<IPage<IncidentDto>> {
    const group = await IncidentGroupModel.findByPk(groupId);
    if (!group) throw new NotFoundError('The incident was not found.');
    const { rows, count: total } = await IncidentModel.findAndCountAll({
      where: { fingerprint: group.fingerprint },
      order: [['id', 'DESC']],
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    return { items: rows.map(toIncident), page, perPage, total };
  }

  /** A resolved kind opens again when it comes back; an ignored one is counted without an alert. */
  async changeStatus(groupId: number, status: IncidentStatus, actorUserId: number): Promise<IncidentGroupDto> {
    const group = await this.unitOfWork.run(async (unit) => {
      const transaction = toSequelizeTransaction(unit);
      const row = await IncidentGroupModel.findByPk(groupId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!row) throw new NotFoundError('The incident was not found.');
      if (row.status === status) return row;
      const details = { from: row.status, to: status };
      await row.update({ status }, { transaction });
      await this.auditLog.record(
        { actorUserId, action: 'audit.changeIncidentStatus', entityType: 'incident_group', entityId: groupId, details },
        unit,
      );
      return row;
    });
    const [changed] = await this.withLatest([group]);
    if (!changed) throw new NotFoundError('The incident was not found.');
    return changed;
  }

  private async withLatest(groups: readonly IncidentGroupModel[]): Promise<IncidentGroupDto[]> {
    const fingerprints = groups.map(({ fingerprint }) => fingerprint);
    const rows = await IncidentModel.findAll({
      where: {
        fingerprint: fingerprints,
        id: {
          [Op.eq]: literal(
            '(SELECT max(id) FROM audit.incident same WHERE same.fingerprint = "IncidentModel".fingerprint)',
          ),
        },
      },
    });
    const latest = new Map(rows.map((row) => [row.fingerprint, toIncident(row)]));
    return groups.flatMap((group) => {
      const incident = latest.get(group.fingerprint);
      if (!incident) return [];
      return {
        id: group.id as number,
        status: group.status,
        incidentCount: group.incidentCount,
        firstSeenAt: group.firstSeenAt.toISOString(),
        lastSeenAt: group.lastSeenAt.toISOString(),
        latest: incident,
      };
    });
  }
}
