import { createHash } from 'node:crypto';
import { basename } from 'node:path';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError } from '#common/domain/errors.js';
import { MediaFacade } from '../../../../../../catalog/media/index.js';
import { type IListingPhoto, isPicture } from '../../../../domain/listings/listing-photo.js';
import {
  type IListingPhotoRepository,
  LISTING_PHOTO_REPOSITORY,
} from '../../ports/listing-photo.repository.interface.js';
import { type IPartnerRepository, PARTNER_REPOSITORY } from '../../../partners/ports/partner.repository.interface.js';
import { ListingLocker } from '../../services/listing.locker.js';
import { UploadListingPhotosCommand } from './upload-listing-photos.command.js';

const MAX_NAME_LENGTH = 180;

/** Without control characters and folders. */
const cleanName = (name: string): string =>
  basename(name)
    .replaceAll(/\p{Cc}/gu, '')
    .slice(0, MAX_NAME_LENGTH);

@CommandHandler(UploadListingPhotosCommand)
export class UploadListingPhotosHandler implements ICommandHandler<UploadListingPhotosCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(PARTNER_REPOSITORY) private readonly partners: IPartnerRepository,
    @Inject(LISTING_PHOTO_REPOSITORY) private readonly photos: IListingPhotoRepository,
    private readonly media: MediaFacade,
    private readonly locker: ListingLocker,
  ) {}

  async execute({ sellerUserId, pictures }: UploadListingPhotosCommand): Promise<readonly IListingPhoto[]> {
    this.locker.assertCanSell(await this.partners.find({ userId: sellerUserId }));
    if (!pictures.every(({ bytes }) => isPicture(bytes)))
      throw new InvalidRequestError('Use actual JPG, PNG or WebP merchandise photos.', {
        reason: 'PARTNER_PHOTOS_INVALID',
      });
    const urls: string[] = [];
    try {
      for (const { bytes } of pictures) urls.push(await this.media.savePublicPicture(bytes));
      const publicationConsentAt = new Date();
      const added = pictures.map(({ bytes, originalName }, index) => ({
        ownerUserId: sellerUserId,
        url: urls[index] ?? '',
        sha256: createHash('sha256').update(bytes).digest('hex'),
        originalName: cleanName(originalName),
        publicationConsentAt,
      }));
      return await this.unitOfWork.run((transaction) => this.photos.add(added, transaction));
    } catch (error) {
      await Promise.all(urls.map((url) => this.media.removePublicPicture(url)));
      throw error;
    }
  }
}
