import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { MediaFacade } from '../../../../../../catalog/media/index.js';
import {
  type IMarketingAsset,
  type IMarketingRecords,
  MARKETING_RECORDS,
} from '../../../shared/ports/marketing-records.interface.js';
import { AddAssetCommand } from './add-asset.command.js';

const MAX_TITLE_LENGTH = 255;

@CommandHandler(AddAssetCommand)
export class AddAssetHandler implements ICommandHandler<AddAssetCommand> {
  constructor(
    @Inject(MARKETING_RECORDS) private readonly records: IMarketingRecords,
    private readonly media: MediaFacade,
  ) {}

  async execute({ content, title, byUserId }: AddAssetCommand): Promise<IMarketingAsset> {
    const file = await this.media.savePublicMedia(content);
    return this.records.addAsset({ ...file, title: title.slice(0, MAX_TITLE_LENGTH) }, byUserId);
  }
}
