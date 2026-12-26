import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError } from '#common/domain/errors.js';
import { listingModeratedEvent } from '#events/marketplace.events.js';
import { assertStillWithinLimits } from '../../../../domain/partners/seller-limits.policy.js';
import { type IListingRepository, LISTING_REPOSITORY } from '../../ports/listing.repository.interface.js';
import { type ILockedListing, ListingLocker } from '../../services/listing.locker.js';
import { ListingRecorder } from '../../services/listing.recorder.js';
import { ModerateListingCommand } from './moderate-listing.command.js';

@CommandHandler(ModerateListingCommand)
export class ModerateListingHandler implements ICommandHandler<ModerateListingCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(LISTING_REPOSITORY) private readonly listings: IListingRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly locker: ListingLocker,
    private readonly recorder: ListingRecorder,
  ) {}

  execute({ listingId, actorUserId, moderation }: ModerateListingCommand): Promise<void> {
    const { action, reason, expectedVersion } = moderation;
    return this.unitOfWork.run(async (transaction) => {
      const locked = await this.locker.lock(listingId, transaction);
      const { partner, listing } = locked;
      listing.assertVersion(expectedVersion);
      listing.moderate(action);
      if (action === 'approve') await this.assertMaySell(locked, transaction);
      const isChecked = action === 'approve';
      const details = { reason, actualPhotosVerified: isChecked, descriptionVerified: isChecked };
      await this.recorder.save(listing, { actorUserId, action, details }, transaction);
      const { partnerId, version, name } = listing.props;
      const sellerUserId = partner.props.userId;
      const moderated = { listingId, partnerId, version, name, sellerUserId, decision: action, reason };
      await this.events.publish([listingModeratedEvent.of(moderated)], { transaction });
    });
  }

  private async assertMaySell({ partner, listing }: ILockedListing, transaction: ITransaction): Promise<void> {
    if (!partner.isActive)
      throw new InvalidRequestError('Only an active seller can have a listing approved.', {
        reason: 'PARTNER_REVIEW_REQUIRED',
      });
    const openListings = await this.listings.countOpen(partner.props.id, transaction);
    assertStillWithinLimits(partner.limits, listing.props, openListings);
  }
}
