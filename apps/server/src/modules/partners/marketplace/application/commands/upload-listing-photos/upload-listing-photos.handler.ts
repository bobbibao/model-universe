import { createHash } from 'node:crypto';
import { basename } from 'node:path';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError } from '#common/domain/errors.js';
import { type IListingPhoto, pictureExtension } from '../../../domain/listing-photo.js';
import {
  type IListingPhotoRepository,
  LISTING_PHOTO_REPOSITORY,
} from '../../ports/listing-photo.repository.interface.js';
import { type IPartnerRepository, PARTNER_REPOSITORY } from '../../ports/partner.repository.interface.js';
import { type IPhotoStorage, PHOTO_STORAGE } from '../../ports/photo-storage.interface.js';
import { ListingLocker } from '../../services/listing.locker.js';
import { type IUploadedPicture, UploadListingPhotosCommand } from './upload-listing-photos.command.js';

const MAX_NAME_LENGTH = 180;

const withExtension = ({ bytes, originalName }: IUploadedPicture) => {
  const extension = pictureExtension(bytes);
  if (!extension)
    throw new InvalidRequestError('Use actual JPG, PNG or WebP merchandise photos.', {
      reason: 'PARTNER_PHOTOS_INVALID',
    });
  return { bytes, originalName, extension };
};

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
    @Inject(PHOTO_STORAGE) private readonly storage: IPhotoStorage,
    private readonly locker: ListingLocker,
  ) {}

  async execute({ sellerUserId, pictures }: UploadListingPhotosCommand): Promise<readonly IListingPhoto[]> {
    this.locker.assertCanSell(await this.partners.find({ userId: sellerUserId }));
    const checked = pictures.map(withExtension);
    const urls: string[] = [];
    try {
      for (const { bytes, extension } of checked) urls.push(await this.storage.save(bytes, extension));
      const publicationConsentAt = new Date();
      const added = checked.map(({ bytes, originalName }, index) => ({
        ownerUserId: sellerUserId,
        url: urls[index] ?? '',
        sha256: createHash('sha256').update(bytes).digest('hex'),
        originalName: cleanName(originalName),
        publicationConsentAt,
      }));
      return await this.unitOfWork.run((transaction) => this.photos.add(added, transaction));
    } catch (error) {
      await Promise.all(urls.map((url) => this.storage.remove(url)));
      throw error;
    }
  }
}
