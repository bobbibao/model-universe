import { Command } from '@nestjs/cqrs';
import type { IPrivateFile } from '../../../domain/private-file.js';
import type { FilePurpose } from '../../../domain/upload.policy.js';

export class CompleteUploadCommand extends Command<IPrivateFile> {
  constructor(
    readonly uploader: { readonly userId: number; readonly isAdmin: boolean },
    readonly uploadId: string,
    readonly purpose: FilePurpose,
    readonly originalName: string,
  ) {
    super();
  }
}
