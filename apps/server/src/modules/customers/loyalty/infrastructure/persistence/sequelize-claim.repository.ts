import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IClaimEvidence, IClaimRepository, NewClaim } from '../../application/ports/claim.repository.interface.js';
import { Claim, type IClaim } from '../../domain/claim.entity.js';
import { LoyaltyClaimModel } from './loyalty-claim.model.js';

/** One admin at a time gives points for an old purchase; the number is today's. */
const REVIEW_LOCK = 836_205;

const toClaim = (row: LoyaltyClaimModel): Claim =>
  Claim.restore({
    id: row.id as number,
    userId: row.userId,
    status: row.status,
    transactionReference: row.transactionReference,
    transactionDate: row.transactionDate,
    claimedVnd: row.claimedVnd,
    note: row.note,
    recognizedVnd: row.recognizedVnd,
    verifiedReference: row.verifiedReference,
    reviewReason: row.reviewReason,
    reviewedByUserId: row.reviewedByUserId,
    reviewedAt: row.reviewedAt,
    createdAt: row.createdAt as Date,
  });

/** The photos live in the policies schema. When that module exists, its facade takes the place of these queries. */
@Injectable()
export class SequelizeClaimRepository implements IClaimRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async add(claim: NewClaim, evidenceIds: readonly number[], transaction: ITransaction): Promise<Claim> {
    const inTransaction = toSequelizeTransaction(transaction);
    const added = toClaim(await LoyaltyClaimModel.create({ ...claim }, { transaction: inTransaction }));
    const bound = await this.sequelize.query(
      `UPDATE policies.commerce_evidence SET entity_id = :claimId
        WHERE id IN (:evidenceIds) AND owner_user_id = :userId AND purpose = 'loyalty_claim' AND entity_id IS NULL
        RETURNING id`,
      {
        replacements: { claimId: added.props.id, evidenceIds: [...evidenceIds], userId: claim.userId },
        type: QueryTypes.SELECT,
        transaction: inTransaction,
      },
    );
    if (bound.length !== evidenceIds.length) throw new NotFoundError('Evidence not found or already assigned.');
    return added;
  }

  async find(id: number): Promise<Claim | null> {
    const row = await LoyaltyClaimModel.findByPk(id);
    return row && toClaim(row);
  }

  async findByReference(
    userId: number,
    transactionReference: string,
    transaction: ITransaction,
  ): Promise<Claim | null> {
    const row = await LoyaltyClaimModel.findOne({
      where: { userId, transactionReference },
      transaction: toSequelizeTransaction(transaction),
    });
    return row && toClaim(row);
  }

  async lock(id: number, transaction: ITransaction): Promise<Claim | null> {
    const inTransaction = toSequelizeTransaction(transaction);
    const row = await LoyaltyClaimModel.findByPk(id, {
      transaction: inTransaction,
      lock: inTransaction.LOCK.UPDATE,
    });
    return row && toClaim(row);
  }

  async lockVerifiedReference(verifiedReference: string, transaction: ITransaction): Promise<boolean> {
    const inTransaction = toSequelizeTransaction(transaction);
    await this.sequelize.query('SELECT pg_advisory_xact_lock(:lock)', {
      replacements: { lock: REVIEW_LOCK },
      transaction: inTransaction,
    });
    return (await LoyaltyClaimModel.count({ where: { verifiedReference }, transaction: inTransaction })) > 0;
  }

  async save({ props }: Claim, transaction: ITransaction): Promise<void> {
    const { id, status, recognizedVnd, verifiedReference, reviewReason, reviewedByUserId, reviewedAt } = props;
    await LoyaltyClaimModel.update(
      { status, recognizedVnd, verifiedReference, reviewReason, reviewedByUserId, reviewedAt },
      { where: { id }, transaction: toSequelizeTransaction(transaction) },
    );
  }

  async listOf(userId: number, limit: number): Promise<Claim[]> {
    return (await LoyaltyClaimModel.findAll({ where: { userId }, order: [['id', 'DESC']], limit })).map(toClaim);
  }

  async listSubmitted(): Promise<Claim[]> {
    return (await LoyaltyClaimModel.findAll({ where: { status: 'submitted' }, order: [['id', 'ASC']] })).map(toClaim);
  }

  listEvidence({ id, userId }: Pick<IClaim, 'id' | 'userId'>): Promise<IClaimEvidence[]> {
    return this.sequelize.query<IClaimEvidence>(
      `SELECT id, original_name AS "originalName", mime_type AS "mimeType", size_bytes AS "sizeBytes",
              created_at AS "createdAt"
         FROM policies.commerce_evidence
        WHERE purpose = 'loyalty_claim' AND entity_id = :id AND owner_user_id = :userId ORDER BY id`,
      { replacements: { id, userId }, type: QueryTypes.SELECT },
    );
  }
}
