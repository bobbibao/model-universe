import { createHash, randomUUID } from 'node:crypto';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import {
  type IObjectStorage,
  type IStoredObject,
  OBJECT_STORAGE,
} from '#common/application/object-storage.interface.js';
import { EXTENSIONS, type FileType, fileTypeOf, SIGNATURE_BYTES } from '../../../domain/file-type.js';
import { cleanName, type IPrivateFile } from '../../../domain/private-file.js';
import { acceptedType, assertMayUpload, type FilePurpose } from '../../../domain/upload.policy.js';
import { type IPrivateFileRepository, PRIVATE_FILE_REPOSITORY } from '../../ports/private-file.repository.interface.js';
import { incomingKey } from '../../services/incoming-key.js';
import { CompleteUploadCommand } from './complete-upload.command.js';

/** Checks the content the browser sent and keeps exactly that content as a private file. */
@CommandHandler(CompleteUploadCommand)
export class CompleteUploadHandler implements ICommandHandler<CompleteUploadCommand> {
  constructor(
    @Inject(OBJECT_STORAGE) private readonly storage: IObjectStorage,
    @Inject(PRIVATE_FILE_REPOSITORY) private readonly files: IPrivateFileRepository,
  ) {}

  async execute({ uploader, uploadId, purpose, originalName }: CompleteUploadCommand): Promise<IPrivateFile> {
    assertMayUpload(purpose, uploader.isAdmin);
    const known = await this.files.findByUpload(uploadId);
    if (known?.uploadedByUserId === uploader.userId && known.purpose === purpose) return known;

    const incoming = incomingKey(uploadId, { uploaderUserId: uploader.userId, purpose });
    const upload = await this.storage.read('private', incoming);
    if (!upload) throw new NotFoundError('The upload was not found.');
    const { mimeType, sha256 } = await this.check(purpose, upload);
    const key = `files/${randomUUID()}.${EXTENSIONS[mimeType]}`;
    // The browser may still replace its upload; only the content that was checked is kept.
    if (!(await this.storage.copyIfUnchanged({ key: incoming, etag: upload.etag }, key, mimeType)))
      throw new ConflictError('The file changed while it was checked. Upload it again.', { reason: 'FILE_CHANGED' });
    return this.files.add({
      uploadId,
      key,
      purpose,
      mimeType,
      sha256,
      sizeBytes: upload.sizeBytes,
      originalName: cleanName(originalName),
      uploadedByUserId: uploader.userId,
    });
  }

  private async check(
    purpose: FilePurpose,
    { sizeBytes, content }: IStoredObject,
  ): Promise<{ readonly mimeType: FileType; readonly sha256: string }> {
    const hash = createHash('sha256');
    let start = Buffer.alloc(0);
    let mimeType: FileType | undefined;
    for await (const chunk of content) {
      hash.update(chunk);
      if (mimeType) continue;
      start = Buffer.concat([start, chunk]);
      // Refuses a wrong file before the rest of it is read.
      if (start.length >= SIGNATURE_BYTES) mimeType = acceptedType(purpose, { mimeType: fileTypeOf(start), sizeBytes });
    }
    mimeType ??= acceptedType(purpose, { mimeType: fileTypeOf(start), sizeBytes });
    return { mimeType, sha256: hash.digest('hex') };
  }
}
