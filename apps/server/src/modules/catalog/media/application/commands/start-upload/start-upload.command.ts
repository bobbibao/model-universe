import { Command } from '@nestjs/cqrs';
import type { FileType } from '../../../domain/file-type.js';
import type { FilePurpose } from '../../../domain/upload.policy.js';

export interface IStartedUpload {
  readonly uploadId: string;
  /** Send the file there with `PUT` and these headers. */
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly expiresAt: Date;
}

export class StartUploadCommand extends Command<IStartedUpload> {
  constructor(
    readonly uploader: { readonly userId: number; readonly isAdmin: boolean },
    readonly purpose: FilePurpose,
    readonly file: { readonly mimeType: FileType; readonly sizeBytes: number },
  ) {
    super();
  }
}
