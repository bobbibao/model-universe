import { Inject, Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import type { IPageRequest } from '#common/application/page.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { businessDay } from '#common/domain/business-day.js';
import { ConflictError, InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import type { IPeriod } from '#common/domain/period.js';
import { type IKeyedRequest, requestIdentity } from '#common/domain/request-identity.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  CapitalEntryDto,
  CapitalEntryPageDto,
  ListedCapitalEntryDto,
  RecordCapitalDto,
} from '../dto/capital-entry.dto.js';
import { CapitalEntryModel } from '../models/capital-entry.model.js';
import type { CapitalKind } from '../policies/capital.policy.js';
import { CapitalLock } from './capital.lock.js';

const toEntry = (row: CapitalEntryModel): CapitalEntryDto => ({
  id: row.id as number,
  kind: row.kind,
  contributor: row.contributor,
  amountVnd: Number(row.amountVnd),
  effectiveOn: row.effectiveOn,
  paymentMethod: row.paymentMethod,
  note: row.note,
  reversesId: row.reversesId,
  recordedByUserId: row.actorUserId,
  createdAt: (row.createdAt as Date).toISOString(),
});

/** Those that count: neither taken back nor taking another one back. */
const onlyEffective = (rows: readonly CapitalEntryModel[]): CapitalEntryModel[] => {
  const reversed = new Set(rows.map(({ reversesId }) => reversesId));
  return rows.filter(({ id, reversesId }) => reversesId === null && !reversed.has(id as number));
};

/** The book of what the owner put into the shop and took back. A mistake is taken back by an opposite entry. */
@Injectable()
export class CapitalService {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    private readonly lock: CapitalLock,
  ) {}

  /** The newest first. */
  async list({ from, to }: IPeriod, { page, perPage }: IPageRequest, kind?: CapitalKind): Promise<CapitalEntryPageDto> {
    const { rows, count: total } = await CapitalEntryModel.findAndCountAll({
      where: { effectiveOn: { [Op.between]: [from, to] }, ...(kind && { kind }) },
      order: [
        ['effectiveOn', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: perPage,
      offset: (page - 1) * perPage,
    });
    const openings = onlyEffective(await CapitalEntryModel.findAll({ where: { kind: 'OPENING' } }));
    return {
      items: await this.withReversals(rows),
      ...{ page, perPage, total, hasOpening: openings.length > 0 },
    };
  }

  async get(id: number): Promise<ListedCapitalEntryDto> {
    const [entry] = await this.withReversals(await CapitalEntryModel.findAll({ where: { id } }));
    if (!entry) throw new NotFoundError('The entry was not found.');
    return entry;
  }

  record(entry: RecordCapitalDto, request: IKeyedRequest): Promise<CapitalEntryDto> {
    return this.write(request, entry, (rows) => {
      if (entry.effectiveOn > businessDay(new Date()))
        throw new InvalidRequestError('Capital is recorded on the day it moves, not before.', { reason: 'FUTURE_DAY' });
      const entries = onlyEffective(rows);
      const opening = entries.find(({ kind }) => kind === 'OPENING');
      if (entry.kind === 'OPENING') {
        if (opening)
          throw new ConflictError('The capital from before is recorded already.', { reason: 'OPENING_KNOWN' });
        if (entries.some(({ effectiveOn }) => effectiveOn < entry.effectiveOn))
          throw new ConflictError('It covers what was put in before: later entries cannot be older.', {
            reason: 'ENTRY_BEFORE_OPENING',
          });
      } else if (opening && entry.effectiveOn < opening.effectiveOn)
        throw new ConflictError('The capital of that day is a part of what the shop started with.', {
          reason: 'ENTRY_BEFORE_OPENING',
        });
      return { ...entry, reversesId: null };
    });
  }

  /** On the day of the entry, so that every period since becomes right. */
  reverse(id: number, note: string, request: IKeyedRequest): Promise<CapitalEntryDto> {
    return this.write(request, { reversesId: id, note }, (rows) => {
      const original = rows.find((row) => row.id === id);
      if (!original) throw new NotFoundError('The entry was not found.');
      if (original.reversesId !== null)
        throw new InvalidRequestError('Only an original entry can be taken back.', { reason: 'ENTRY_IS_REVERSAL' });
      if (!onlyEffective(rows).includes(original))
        throw new ConflictError('The entry was taken back already.', { reason: 'ENTRY_ALREADY_REVERSED' });
      const { kind, contributor, effectiveOn, paymentMethod } = original;
      const amountVnd = -Number(original.amountVnd);
      return { kind, contributor, effectiveOn, paymentMethod, amountVnd, note, reversesId: id };
    });
  }

  private async withReversals(rows: readonly CapitalEntryModel[]): Promise<ListedCapitalEntryDto[]> {
    const reversals = await CapitalEntryModel.findAll({ where: { reversesId: rows.map(({ id }) => id as number) } });
    const reversed = new Set(reversals.map(({ reversesId }) => reversesId));
    return rows.map((row) => ({ ...toEntry(row), isReversed: reversed.has(row.id as number) }));
  }

  /** The same request again finds the entry it made. */
  private write(
    request: IKeyedRequest,
    content: object,
    check: (rows: readonly CapitalEntryModel[]) => RecordCapitalDto & { readonly reversesId: number | null },
  ): Promise<CapitalEntryDto> {
    const identity = requestIdentity(request, content);
    return this.unitOfWork.run(async (unit) => {
      const transaction = toSequelizeTransaction(unit);
      await this.lock.take(unit);
      const rows = await CapitalEntryModel.findAll({ transaction });
      const known = rows.find(({ requestKey }) => requestKey === identity.requestKey);
      if (known && known.requestDigest !== identity.requestDigest)
        throw new ConflictError('This key was used for another entry.', { reason: 'REQUEST_KEY_REUSED' });
      if (known) return toEntry(known);

      const { actorUserId } = request;
      const entry = toEntry(
        await CapitalEntryModel.create({ ...check(rows), ...identity, actorUserId }, { transaction }),
      );
      const { id, kind, amountVnd, effectiveOn, reversesId } = entry;
      await this.auditLog.record(
        {
          ...{ actorUserId, action: reversesId === null ? 'capital.record' : 'capital.reverse' },
          ...{ entityType: 'capital_entry', entityId: id, details: { kind, amountVnd, effectiveOn, reversesId } },
        },
        unit,
      );
      return entry;
    });
  }
}
