import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { type IListingRepository, LISTING_REPOSITORY } from '../../ports/listing.repository.interface.js';
import { ListingContentChecker, photoSnapshot } from '../../services/listing-content.checker.js';
import { ListingLocker } from '../../services/listing.locker.js';
import { ListingRecorder } from '../../services/listing.recorder.js';
import { SellerObligations } from '../../../partners/services/seller-obligations.js';
import { EditListingCommand } from './edit-listing.command.js';

@CommandHandler(EditListingCommand)
export class EditListingHandler implements ICommandHandler<EditListingCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(LISTING_REPOSITORY) private readonly listings: IListingRepository,
    private readonly locker: ListingLocker,
    private readonly obligations: SellerObligations,
    private readonly checker: ListingContentChecker,
    private readonly recorder: ListingRecorder,
  ) {}

  execute({ listingId, sellerUserId, edit }: EditListingCommand): Promise<void> {
    const { content, photoIds, expectedVersion, expectedStock } = edit;
    return this.unitOfWork.run(async (transaction) => {
      const { partner, listing } = await this.locker.lock(listingId, transaction, sellerUserId);
      this.locker.assertCanSell(partner);
      listing.assertVersion(expectedVersion);
      if (await this.obligations.hasOpenGuarantee([listingId], transaction))
        throw new ConflictError('Resolve the accepted guarantee before revising merchandise.', {
          reason: 'PARTNER_GUARANTEE_HELD',
        });
      const photos = await this.checker.check(partner, content, photoIds, transaction, listingId);
      listing.edit(content, photos.cover, expectedStock);
      const urls = photos.gallery.map(({ url }) => url);
      await this.listings.replaceGallery(listingId, urls, transaction);
      const details = { fields: content, photos: photoSnapshot(photos), conditionConfirmed: true };
      await this.recorder.save(listing, { actorUserId: sellerUserId, action: 'edited', details }, transaction);
    });
  }
}
