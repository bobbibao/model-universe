import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import type {
  IEvidenceFile,
  IEvidenceStore,
  IEvidenceSubject,
} from '../../application/ports/evidence.store.interface.js';
import { optionally } from './request-queries.js';

const COLUMNS = `id, original_name AS "originalName", mime_type AS "mimeType", purpose, size_bytes AS "sizeBytes",
  sha256, created_at AS "createdAt"`;

/** Private files live in the policies schema. When that module exists, its facade takes the place of these queries. */
@Injectable()
export class SequelizeEvidenceStore implements IEvidenceStore {
  constructor(private readonly sequelize: Sequelize) {}

  async bind(
    ids: readonly number[],
    ownerUserId: number,
    { purpose, entityId }: IEvidenceSubject,
    transaction: ITransaction,
  ): Promise<IEvidenceFile[]> {
    // A file that already belongs to another record is not taken away from it.
    const files = await this.select(
      `UPDATE policies.commerce_evidence SET entity_id = :entityId
        WHERE id IN (:ids) AND owner_user_id = :ownerUserId AND purpose = :purpose
          AND (entity_id IS NULL OR entity_id = :entityId)
        RETURNING ${COLUMNS}`,
      { ids: [...ids], ownerUserId, purpose, entityId },
      transaction,
    );
    if (files.length !== ids.length) throw new NotFoundError('Evidence not found or already assigned.');
    return files;
  }

  list(
    { purpose, entityId }: IEvidenceSubject,
    ownerUserId?: number,
    transaction?: ITransaction,
  ): Promise<IEvidenceFile[]> {
    return this.select(
      `SELECT ${COLUMNS} FROM policies.commerce_evidence
        WHERE purpose = :purpose AND entity_id = :entityId
          ${ownerUserId === undefined ? '' : 'AND owner_user_id = :ownerUserId'}
        ORDER BY id`,
      { purpose, entityId, ownerUserId },
      transaction,
    );
  }

  async listByIds(ids: readonly number[], transaction: ITransaction): Promise<IEvidenceFile[]> {
    if (ids.length === 0) return [];
    const query = `SELECT ${COLUMNS} FROM policies.commerce_evidence WHERE id IN (:ids) ORDER BY id`;
    return this.select(query, { ids: [...ids] }, transaction);
  }

  private select(
    query: string,
    replacements: Record<string, unknown>,
    transaction?: ITransaction,
  ): Promise<IEvidenceFile[]> {
    return this.sequelize.query<IEvidenceFile>(query, {
      replacements,
      type: QueryTypes.SELECT,
      ...optionally(transaction),
    });
  }
}
