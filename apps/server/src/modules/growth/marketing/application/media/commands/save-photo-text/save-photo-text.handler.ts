import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { tidyPlacements } from '../../../../domain/media/photo-text.js';
import { type IPhotoTextRepository, PHOTO_TEXT_REPOSITORY } from '../../ports/photo-text.repository.interface.js';
import { PhotoProductFinder, photosOf } from '../../services/photo-product.finder.js';
import { SavePhotoTextCommand } from './save-photo-text.command.js';

@CommandHandler(SavePhotoTextCommand)
export class SavePhotoTextHandler implements ICommandHandler<SavePhotoTextCommand> {
  constructor(
    @Inject(PHOTO_TEXT_REPOSITORY) private readonly photoTexts: IPhotoTextRepository,
    private readonly products: PhotoProductFinder,
  ) {}

  /** A photo that was taken off the product meanwhile loses its placement. */
  async execute({ productId, photoText }: SavePhotoTextCommand): Promise<void> {
    const photos = photosOf(await this.products.get(productId));
    const placements = tidyPlacements(photoText.placements.filter(({ photoUrl }) => photos.includes(photoUrl)));
    await this.photoTexts.save(productId, { ...photoText, placements });
  }
}
