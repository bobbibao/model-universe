import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { listingWithdrawnEvent } from '#events/marketplace.events.js';
import { ListingLocker } from '../../services/listing.locker.js';
import { ListingRecorder } from '../../services/listing.recorder.js';
import { SellerObligations } from '../../../partners/services/seller-obligations.js';
import { HideOwnListingCommand } from './hide-own-listing.command.js';

@CommandHandler(HideOwnListingCommand)
export class HideOwnListingHandler implements ICommandHandler<HideOwnListingCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly locker: ListingLocker,
    private readonly recorder: ListingRecorder,
    private readonly obligations: SellerObligations,
  ) {}

  execute({ listingId, sellerUserId, expectedVersion }: HideOwnListingCommand): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const { partner, listing } = await this.locker.lock(listingId, transaction, sellerUserId);
      this.locker.assertCanSell(partner);
      listing.assertVersion(expectedVersion);
      listing.hide();
      await this.recorder.save(listing, { actorUserId: sellerUserId, action: 'hide', details: {} }, transaction);
      // Only a listing with a deposit needs staff.
      if (!(await this.obligations.hasOpenGuarantee([listingId], transaction))) return;
      const { partnerId, version, name } = listing.props;
      await this.events.publish([listingWithdrawnEvent.of({ listingId, partnerId, version, name })], {
        transaction,
      });
    });
  }
}
