import { randomUUID } from 'node:crypto';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IObjectStorage, OBJECT_STORAGE } from '#common/application/object-storage.interface.js';
import { acceptedType, assertMayUpload } from '../../../domain/upload.policy.js';
import { incomingKey } from '../../services/incoming-key.js';
import { type IStartedUpload, StartUploadCommand } from './start-upload.command.js';

const EXPIRES_IN_SECONDS = 300;

/** Writes nothing: a file exists only after `complete-upload` has checked it. */
@CommandHandler(StartUploadCommand)
export class StartUploadHandler implements ICommandHandler<StartUploadCommand> {
  constructor(@Inject(OBJECT_STORAGE) private readonly storage: IObjectStorage) {}

  async execute({ uploader, purpose, file }: StartUploadCommand): Promise<IStartedUpload> {
    assertMayUpload(purpose, uploader.isAdmin);
    acceptedType(purpose, file);
    const uploadId = randomUUID();
    const expiresAt = new Date(Date.now() + EXPIRES_IN_SECONDS * 1000);
    const key = incomingKey(uploadId, { uploaderUserId: uploader.userId, purpose });
    return { uploadId, expiresAt, ...(await this.storage.signUpload(key, file, EXPIRES_IN_SECONDS)) };
  }
}
