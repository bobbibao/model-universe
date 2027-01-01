import { Injectable } from '@nestjs/common';
import type { IPrivateFile } from '../../domain/private-file.js';
import { type FilePurpose, isOfTheShop } from '../../domain/upload.policy.js';
import type { IFileReader } from '../ports/file-reader.interface.js';

@Injectable()
export class FileReaderRegistry {
  private readonly readers = new Map<FilePurpose, IFileReader>();

  register(reader: IFileReader): void {
    if (this.readers.has(reader.purpose))
      throw new Error(`Who reads files for ${reader.purpose} is already registered.`);
    this.readers.set(reader.purpose, reader);
  }

  /** An admin reads everything, a person what they uploaded; anything else only when the owning module says so. */
  async canRead(
    { purpose, recordId, uploadedByUserId }: IPrivateFile,
    { userId, isAdmin }: { readonly userId: number; readonly isAdmin: boolean },
  ): Promise<boolean> {
    if (isAdmin) return true;
    if (uploadedByUserId === userId && !isOfTheShop(purpose)) return true;
    return recordId !== null && ((await this.readers.get(purpose)?.canRead(recordId, userId)) ?? false);
  }
}
