import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IEvidenceFile,
  IEvidenceStore,
  PartnerEvidencePurpose,
} from '../../application/ports/evidence.store.interface.js';

/** Private files live in the policies schema. When that module exists, its facade takes the place of these queries. */
@Injectable()
export class SequelizeEvidenceStore implements IEvidenceStore {
  constructor(private readonly sequelize: Sequelize) {}

  async bind(
    ids: readonly number[],
    ownerUserId: number,
    purpose: PartnerEvidencePurpose,
    partnerId: number,
    transaction: ITransaction,
  ): Promise<void> {
    // A file that already belongs to another record is not taken away from it.
    const bound = await this.sequelize.query<{ id: number }>(
      `UPDATE policies.commerce_evidence SET entity_id = :partnerId
        WHERE id IN (:ids) AND owner_user_id = :ownerUserId AND purpose = :purpose
          AND (entity_id IS NULL OR entity_id = :partnerId)
        RETURNING id`,
      {
        replacements: { ids: [...ids], ownerUserId, purpose, partnerId },
        type: QueryTypes.SELECT,
        transaction: toSequelizeTransaction(transaction),
      },
    );
    if (bound.length !== ids.length) throw new NotFoundError('Evidence not found or already assigned.');
  }

  list(ownerUserId: number, purpose: PartnerEvidencePurpose, partnerId: number): Promise<IEvidenceFile[]> {
    return this.sequelize.query<IEvidenceFile>(
      `SELECT id, owner_user_id AS "ownerUserId", original_name AS "originalName", mime_type AS "mimeType",
              size_bytes AS "sizeBytes", sha256, created_at AS "createdAt"
         FROM policies.commerce_evidence
        WHERE owner_user_id = :ownerUserId AND purpose = :purpose AND entity_id = :partnerId ORDER BY id`,
      { replacements: { ownerUserId, purpose, partnerId }, type: QueryTypes.SELECT },
    );
  }
}
