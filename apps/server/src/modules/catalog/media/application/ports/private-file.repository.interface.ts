import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IPrivateFile } from '../../domain/private-file.js';
import type { FilePurpose } from '../../domain/upload.policy.js';

export interface INewPrivateFile extends Omit<IPrivateFile, 'createdAt' | 'id' | 'recordId'> {
  /** One upload is one file, however often it is reported. */
  readonly uploadId: string;
  readonly key: string;
}

/** The files of one record, such as the photos of a buyback request. */
export interface IFileSubject {
  readonly purpose: FilePurpose;
  readonly recordId: number;
}

export interface IPrivateFileRepository {
  /** The file of this upload, whoever recorded it first. */
  add(file: INewPrivateFile): Promise<IPrivateFile>;
  findByUpload(uploadId: string): Promise<IPrivateFile | null>;
  findWithKey(id: number): Promise<{ readonly file: IPrivateFile; readonly key: string } | null>;
  repeatedEvidence(purpose: FilePurpose): Promise<number[][]>;
  listByIds(ids: readonly number[], transaction?: ITransaction): Promise<IPrivateFile[]>;
  /** The oldest first. */
  listOf(subject: IFileSubject, uploaderUserId?: number, transaction?: ITransaction): Promise<IPrivateFile[]>;
  /** Those that now belong to the record: uploaded for it by this person, and not given to another one. */
  attach(
    ids: readonly number[],
    subject: IFileSubject,
    uploaderUserId: number,
    transaction: ITransaction,
  ): Promise<IPrivateFile[]>;
}

export const PRIVATE_FILE_REPOSITORY = Symbol('PRIVATE_FILE_REPOSITORY');
