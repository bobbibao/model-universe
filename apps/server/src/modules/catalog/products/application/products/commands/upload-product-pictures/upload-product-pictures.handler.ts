import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { MediaFacade } from '../../../../../media/index.js';
import { UploadProductPicturesCommand } from './upload-product-pictures.command.js';

@CommandHandler(UploadProductPicturesCommand)
export class UploadProductPicturesHandler implements ICommandHandler<UploadProductPicturesCommand> {
  constructor(private readonly media: MediaFacade) {}

  async execute({ pictures }: UploadProductPicturesCommand): Promise<string[]> {
    const urls: string[] = [];
    try {
      for (const picture of pictures) urls.push(await this.media.savePublicPicture(picture));
      return urls;
    } catch (error) {
      await Promise.all(urls.map((url) => this.media.removePublicPicture(url)));
      throw error;
    }
  }
}
