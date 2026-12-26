import { Command } from '@nestjs/cqrs';
import type { IMarketingAsset } from '../../../shared/ports/marketing-records.interface.js';

/** Staff upload a picture or video for posts and ads. */
export class AddAssetCommand extends Command<IMarketingAsset> {
  constructor(
    readonly content: Uint8Array,
    readonly title: string,
    readonly byUserId: number,
  ) {
    super();
  }
}
