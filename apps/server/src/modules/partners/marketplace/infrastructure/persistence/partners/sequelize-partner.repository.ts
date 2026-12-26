import { Injectable } from '@nestjs/common';
import { col, fn, literal, Op, type WhereOptions, where as compare } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { nextId } from '#database/next-id.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { omit } from '#common/domain/omit.js';
import type {
  INewPartnerEvent,
  IPartnerEvent,
  IPartnerFilter,
  IPartnerPage,
  IPartnerRepository,
} from '../../../application/partners/ports/partner.repository.interface.js';
import { type IPartnerProps, Partner, type PartnerStatus } from '../../../domain/partners/partner.entity.js';
import { PartnerEventModel } from './partner-event.model.js';
import { PartnerProfileModel } from './partner-profile.model.js';

/** Namespace of the advisory locks on customers who apply. */
const APPLICANT_LOCK = 836_290;

const toRow = ({ props }: Partner) => {
  const { evidenceIds: currentEvidenceIds, ...columns } = props;
  return { ...columns, currentEvidenceIds };
};

const toPartner = (row: PartnerProfileModel): Partner =>
  Partner.restore({
    id: row.id as number,
    userId: row.userId,
    requestKey: row.requestKey,
    requestDigest: row.requestDigest,
    status: row.status,
    version: row.version,
    application: row.application,
    evidenceIds: row.currentEvidenceIds,
    identityVerifiedAt: row.identityVerifiedAt,
    bankVerifiedAt: row.bankVerifiedAt,
    pendingBankChange: row.pendingBankChange,
    maxListings: row.maxListings,
    maxListingValueVnd: row.maxListingValueVnd,
    createdAt: row.createdAt as Date,
    updatedAt: row.updatedAt as Date,
  });

const matches = ({ status, search }: IPartnerFilter): WhereOptions => ({
  [Op.and]: [
    ...(status ? [{ status }] : []),
    ...(search
      ? [
          compare(literal(`application->>'displayName'`), {
            [Op.iLike]: `%${search.replaceAll(/[\\%_]/g, String.raw`\$&`)}%`,
          }),
        ]
      : []),
  ],
});

@Injectable()
export class SequelizePartnerRepository implements IPartnerRepository {
  constructor(private readonly sequelize: Sequelize) {}

  nextId(transaction: ITransaction): Promise<number> {
    return nextId(this.sequelize, 'marketplace.partner_profile', transaction);
  }

  async lockApplicant(userId: number, transaction: ITransaction): Promise<void> {
    await this.sequelize.query('SELECT pg_advisory_xact_lock(:namespace, :userId)', {
      replacements: { namespace: APPLICANT_LOCK, userId },
      transaction: toSequelizeTransaction(transaction),
    });
  }

  async add(partner: Partner, transaction: ITransaction): Promise<void> {
    await PartnerProfileModel.create(toRow(partner), { transaction: toSequelizeTransaction(transaction) });
  }

  async find(
    where: Partial<Pick<IPartnerProps, 'id' | 'userId'>>,
    transaction?: ITransaction,
  ): Promise<Partner | null> {
    const row = await PartnerProfileModel.findOne({
      where,
      transaction: transaction ? toSequelizeTransaction(transaction) : null,
    });
    return row && toPartner(row);
  }

  async lock(where: Partial<Pick<IPartnerProps, 'id' | 'userId'>>, transaction: ITransaction): Promise<Partner | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await PartnerProfileModel.findOne({
      where,
      transaction: inTransaction,
      lock: inTransaction.LOCK.UPDATE,
    });
    return row && toPartner(row);
  }

  async save(partner: Partner, transaction: ITransaction): Promise<void> {
    await PartnerProfileModel.update(omit(toRow(partner), 'createdAt', 'updatedAt'), {
      where: { id: partner.props.id },
      transaction: toSequelizeTransaction(transaction),
    });
  }

  async addEvent(event: INewPartnerEvent, transaction: ITransaction): Promise<void> {
    await PartnerEventModel.create({ ...event }, { transaction: toSequelizeTransaction(transaction) });
  }

  async listEvents(partnerId: number): Promise<IPartnerEvent[]> {
    const rows = await PartnerEventModel.findAll({ where: { partnerId }, order: [['id', 'ASC']] });
    return rows.map(({ id, actorUserId, action, details, createdAt }) => ({
      id: id as number,
      partnerId,
      actorUserId,
      action,
      details,
      createdAt: createdAt as Date,
    }));
  }

  async list(filter: IPartnerFilter): Promise<IPartnerPage> {
    const { rows, count } = await PartnerProfileModel.findAndCountAll({
      where: matches(filter),
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
      offset: filter.offset,
      limit: filter.limit,
    });
    return { partners: rows.map(toPartner), count };
  }

  async listByIds(ids: readonly number[]): Promise<Partner[]> {
    const rows = await PartnerProfileModel.findAll({ where: { id: [...ids] }, order: [['id', 'ASC']] });
    return rows.map(toPartner);
  }

  async countByStatus(): Promise<Partial<Record<PartnerStatus, number>>> {
    const rows = await PartnerProfileModel.findAll({
      attributes: ['status', [fn('count', col('id')), 'total']],
      group: ['status'],
    });
    return Object.fromEntries(rows.map((row) => [row.status, Number(row.get('total'))]));
  }
}
