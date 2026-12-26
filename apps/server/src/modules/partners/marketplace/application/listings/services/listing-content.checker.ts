import { Inject, Injectable } from '@nestjs/common';
import { CategoriesService } from '../../../../../catalog/categories/index.js';
import { ConditionsFacade } from '../../../../../catalog/conditions/index.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import { assertShowsUnit, type IListingContent } from '../../../domain/listings/listing.entity.js';
import type { IListingPhoto } from '../../../domain/listings/listing-photo.js';
import type { Partner } from '../../../domain/partners/partner.entity.js';
import { assertMayOffer } from '../../../domain/partners/seller-limits.policy.js';
import { type IListingPhotoRepository, LISTING_PHOTO_REPOSITORY } from '../ports/listing-photo.repository.interface.js';
import { type IListingRepository, LISTING_REPOSITORY } from '../ports/listing.repository.interface.js';

export interface ICheckedPhotos {
  readonly cover: IListingPhoto;
  readonly gallery: readonly IListingPhoto[];
}

/** What a seller wrote about their goods, against their photos, their limits and the catalog. */
@Injectable()
export class ListingContentChecker {
  constructor(
    @Inject(LISTING_PHOTO_REPOSITORY) private readonly photos: IListingPhotoRepository,
    @Inject(LISTING_REPOSITORY) private readonly listings: IListingRepository,
    private readonly categories: CategoriesService,
    private readonly conditions: ConditionsFacade,
  ) {}

  /** `listingId`: the listing that is edited; left out for a new one. */
  async check(
    { props, limits }: Partner,
    content: IListingContent,
    photoIds: readonly number[],
    transaction: ITransaction,
    listingId?: number,
  ): Promise<ICheckedPhotos> {
    const photos = await this.photos.listOwned(photoIds, props.userId, transaction);
    const [cover, ...gallery] = photos;
    if (!cover || photos.length !== photoIds.length) throw new NotFoundError('The requested record was not found.');
    assertShowsUnit(content, photos);
    await this.assertInCatalog(content, transaction);
    assertMayOffer(limits, content, await this.listings.countOpen(props.id, transaction, listingId));
    return { cover, gallery };
  }

  private async assertInCatalog({ categoryId, condition }: IListingContent, transaction: ITransaction): Promise<void> {
    const isKnown =
      (await this.conditions.findUsableType(condition, { transaction })) !== null &&
      (categoryId === null || (await this.categories.exists(categoryId, transaction)));
    if (!isKnown)
      throw new InvalidRequestError('Choose a condition and a category the shop sells.', {
        reason: 'PARTNER_LISTING_INVALID',
      });
  }
}

/** What the history keeps of the pictures: enough to prove which files were shown, and the consent. */
export const photoSnapshot = ({ cover, gallery }: ICheckedPhotos) =>
  [cover, ...gallery].map(({ id, url, sha256, publicationConsentAt }) => ({ id, url, sha256, publicationConsentAt }));
