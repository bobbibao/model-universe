import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { Listing } from '../../../../domain/listings/listing.entity.js';
import { type IListingRepository, LISTING_REPOSITORY } from '../../ports/listing.repository.interface.js';
import { ListingContentChecker, photoSnapshot } from '../../services/listing-content.checker.js';
import { ListingLocker } from '../../services/listing.locker.js';
import { ListingRecorder } from '../../services/listing.recorder.js';
import { CreateListingCommand } from './create-listing.command.js';

/** The lock on the seller makes two listings of the same person wait for each other. */
@CommandHandler(CreateListingCommand)
export class CreateListingHandler implements ICommandHandler<CreateListingCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(LISTING_REPOSITORY) private readonly listings: IListingRepository,
    private readonly locker: ListingLocker,
    private readonly checker: ListingContentChecker,
    private readonly recorder: ListingRecorder,
  ) {}

  execute({ sellerUserId, requestKey, content, photoIds }: CreateListingCommand): Promise<number> {
    return this.unitOfWork.run(async (transaction) => {
      const partner = await this.locker.lockSeller(sellerUserId, transaction);
      const request = { partnerId: partner.props.id, requestKey, content, photoIds };
      const known = await this.listings.findByRequestKey(request.partnerId, requestKey, transaction);
      if (known) {
        known.assertSameRequest(request);
        return known.props.id;
      }
      const photos = await this.checker.check(partner, content, photoIds, transaction);
      const listing = Listing.draft(await this.listings.nextId(transaction), request, photos.cover);
      await this.listings.add(
        listing,
        photos.gallery.map(({ url }) => url),
        transaction,
      );
      const details = { fields: content, photos: photoSnapshot(photos), conditionConfirmed: true };
      await this.recorder.note(listing, { actorUserId: sellerUserId, action: 'created', details }, transaction);
      return listing.props.id;
    });
  }
}
