import { Injectable } from '@nestjs/common';
import type { FilePurpose } from '../../domain/upload.policy.js';
import { Sequelize } from 'sequelize-typescript';
import { Op, QueryTypes, type WhereOptions } from 'sequelize';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type {
  IFileSubject,
  INewPrivateFile,
  IPrivateFileRepository,
} from '../../application/ports/private-file.repository.interface.js';
import type { IPrivateFile } from '../../domain/private-file.js';
import { MediaObjectModel } from './media-object.model.js';

const toFile = (row: MediaObjectModel): IPrivateFile => ({
  id: row.id as number,
  purpose: row.purpose,
  recordId: row.recordId,
  uploadedByUserId: row.uploadedByUserId,
  originalName: row.originalName,
  mimeType: row.mimeType,
  sizeBytes: row.sizeBytes,
  sha256: row.sha256,
  createdAt: row.createdAt as Date,
});

@Injectable()
export class PrivateFileRepository implements IPrivateFileRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async add({ uploadId, ...file }: INewPrivateFile): Promise<IPrivateFile> {
    const [row] = await MediaObjectModel.findOrCreate({ where: { uploadId }, defaults: { uploadId, ...file } });
    return toFile(row);
  }

  async findByUpload(uploadId: string): Promise<IPrivateFile | null> {
    const row = await MediaObjectModel.findOne({ where: { uploadId } });
    return row && toFile(row);
  }

  async findWithKey(id: number): Promise<{ readonly file: IPrivateFile; readonly key: string } | null> {
    const row = await MediaObjectModel.findByPk(id);
    return row && { file: toFile(row), key: row.key };
  }

  async repeatedEvidence(purpose: FilePurpose): Promise<number[][]> {
    const matches = await this.sequelize.query<{ ids: number[] }>(
      `SELECT array_agg(DISTINCT record_id) AS ids FROM media.media_object
       WHERE purpose=:purpose AND record_id IS NOT NULL
       GROUP BY sha256 HAVING count(DISTINCT record_id)>1`,
      { replacements: { purpose }, type: QueryTypes.SELECT },
    );
    return matches.map((match) => match.ids);
  }

  listByIds(ids: readonly number[], transaction?: ITransaction): Promise<IPrivateFile[]> {
    return this.list({ id: { [Op.in]: [...ids] } }, transaction);
  }

  listOf(
    { purpose, recordId }: IFileSubject,
    uploaderUserId?: number,
    transaction?: ITransaction,
  ): Promise<IPrivateFile[]> {
    return this.list(
      { purpose, recordId, ...(uploaderUserId !== undefined && { uploadedByUserId: uploaderUserId }) },
      transaction,
    );
  }

  async attach(
    ids: readonly number[],
    { purpose, recordId }: IFileSubject,
    uploadedByUserId: number,
    transaction: ITransaction,
  ): Promise<IPrivateFile[]> {
    const mine = { id: { [Op.in]: [...ids] }, purpose, uploadedByUserId };
    await MediaObjectModel.update(
      { recordId },
      { where: { ...mine, recordId: null }, transaction: toSequelizeTransaction(transaction) },
    );
    return this.list({ ...mine, recordId }, transaction);
  }

  private async list(where: WhereOptions, transaction?: ITransaction): Promise<IPrivateFile[]> {
    const rows = await MediaObjectModel.findAll({
      where,
      order: [['id', 'ASC']],
      ...(transaction && { transaction: toSequelizeTransaction(transaction) }),
    });
    return rows.map(toFile);
  }
}
