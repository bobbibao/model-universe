import { Command } from '@nestjs/cqrs';

/** Stores pictures for products everybody may see; answers with their addresses in the same order. All or none. */
export class UploadProductPicturesCommand extends Command<string[]> {
  constructor(readonly pictures: readonly Uint8Array[]) {
    super();
  }
}
