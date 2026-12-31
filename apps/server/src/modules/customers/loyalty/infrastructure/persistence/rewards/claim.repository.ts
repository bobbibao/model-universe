import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { IClaimRepository, NewClaim } from '../../../application/rewards/claim.repository.interface.js';
import { Claim } from '../../../domain/rewards/claim.entity.js';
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
    productName: row.productName,
    quantity: row.quantity,
    channel: row.channel,
    orderCode: row.orderCode,
    transferCode: row.transferCode,
    trackingCode: row.trackingCode,
    awardedPoints: row.awardedPoints,
    note: row.note,
    recognizedVnd: row.recognizedVnd,
    verifiedReference: row.verifiedReference,
    reviewReason: row.reviewReason,
    reviewedByUserId: row.reviewedByUserId,
    reviewedAt: row.reviewedAt,
    createdAt: row.createdAt as Date,
  });

@Injectable()
export class ClaimRepository implements IClaimRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async add(claim: NewClaim, transaction: ITransaction): Promise<Claim> {
    return toClaim(await LoyaltyClaimModel.create({ ...claim }, { transaction: toSequelizeTransaction(transaction) }));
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

  async lockVerifiedReference(references: readonly string[], transaction: ITransaction): Promise<boolean> {
    const inTransaction = toSequelizeTransaction(transaction);
    await this.sequelize.query('SELECT pg_advisory_xact_lock(:lock)', {
      replacements: { lock: REVIEW_LOCK },
      transaction: inTransaction,
    });
    return this.hasReward(references, transaction);
  }

  async hasReward(references: readonly string[], transaction: ITransaction): Promise<boolean> {
    if (!references.length) return false;
    const match = { [Op.in]: [...references] };
    return (
      (await LoyaltyClaimModel.count({
        where: {
          status: 'approved',
          [Op.or]: [
            { verifiedReference: match },
            { orderCode: match },
            { trackingCode: match },
            { transferCode: match },
            { transactionReference: match },
          ],
        },
        transaction: toSequelizeTransaction(transaction),
      })) > 0
    );
  }

  async save({ props }: Claim, transaction: ITransaction): Promise<void> {
    const { id, status, awardedPoints, recognizedVnd, verifiedReference, reviewReason, reviewedByUserId, reviewedAt } =
      props;
    await LoyaltyClaimModel.update(
      { status, awardedPoints, recognizedVnd, verifiedReference, reviewReason, reviewedByUserId, reviewedAt },
      { where: { id }, transaction: toSequelizeTransaction(transaction) },
    );
  }

  async listOf(userId: number): Promise<Claim[]> {
    return (await LoyaltyClaimModel.findAll({ where: { userId }, order: [['id', 'DESC']] })).map(toClaim);
  }

  async listAll(): Promise<Claim[]> {
    return (await LoyaltyClaimModel.findAll({ order: [['id', 'ASC']] })).map(toClaim);
  }
}
