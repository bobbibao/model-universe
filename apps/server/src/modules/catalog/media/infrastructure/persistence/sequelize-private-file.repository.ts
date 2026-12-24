import { Injectable } from '@nestjs/common';
import { Op, type WhereOptions } from 'sequelize';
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
export class SequelizePrivateFileRepository implements IPrivateFileRepository {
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
