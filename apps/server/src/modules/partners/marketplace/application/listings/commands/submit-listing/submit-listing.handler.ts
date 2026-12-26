import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { listingSubmittedEvent } from '#events/marketplace.events.js';
import { ListingLocker } from '../../services/listing.locker.js';
import { ListingRecorder } from '../../services/listing.recorder.js';
import { SubmitListingCommand } from './submit-listing.command.js';

@CommandHandler(SubmitListingCommand)
export class SubmitListingHandler implements ICommandHandler<SubmitListingCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly locker: ListingLocker,
    private readonly recorder: ListingRecorder,
  ) {}

  execute({ listingId, sellerUserId, expectedVersion }: SubmitListingCommand): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const { partner, listing } = await this.locker.lock(listingId, transaction, sellerUserId);
      this.locker.assertCanSell(partner);
      listing.assertVersion(expectedVersion);
      listing.submit();
      await this.recorder.save(listing, { actorUserId: sellerUserId, action: 'submit', details: {} }, transaction);
      const { partnerId, version, name, priceVnd } = listing.props;
      await this.events.publish([listingSubmittedEvent.of({ listingId, partnerId, version, name, priceVnd })], {
        transaction,
      });
    });
  }
}
