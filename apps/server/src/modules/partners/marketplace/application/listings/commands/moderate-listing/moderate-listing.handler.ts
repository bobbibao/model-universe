import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { listingModeratedEvent } from '#events/marketplace.events.js';
import { LISTING_PUBLISHED } from '../../../../domain/listing.entity.js';
import { assertStillWithinLimits } from '../../../../domain/seller-limits.policy.js';
import { GUARANTEE_REPOSITORY, type IGuaranteeRepository } from '../../../guarantees/guarantee.repository.interface.js';
import { type IListingRepository, LISTING_REPOSITORY } from '../../listing.repository.interface.js';
import { type ILockedListing, ListingLocker } from '../../listing.locker.js';
import { ListingRecorder } from '../../listing.recorder.js';
import { ModerateListingCommand } from './moderate-listing.command.js';

@CommandHandler(ModerateListingCommand)
export class ModerateListingHandler implements ICommandHandler<ModerateListingCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(LISTING_REPOSITORY) private readonly listings: IListingRepository,
    @Inject(GUARANTEE_REPOSITORY) private readonly guarantees: IGuaranteeRepository,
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
      if (action === 'publish') await this.assertMayBePublished(locked, transaction);
      const isChecked = action === 'approve';
      const details = { reason, actualPhotosVerified: isChecked, descriptionVerified: isChecked };
      const change = { actorUserId, action: action === 'publish' ? LISTING_PUBLISHED : action, details };
      await this.recorder.save(listing, change, transaction);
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

  /** Customers see it from now on, so the shop holds the seller's guarantee for it first. */
  private async assertMayBePublished(locked: ILockedListing, transaction: ITransaction): Promise<void> {
    const { partner, listing } = locked;
    this.locker.assertCanSell(partner);
    await this.assertMaySell(locked, transaction);
    const guarantees = await this.guarantees.list([listing.props.id], transaction);
    if (!guarantees.some((guarantee) => guarantee.covers(listing.props)))
      throw new ConflictError('The guarantee of this listing has not arrived yet.', {
        reason: 'PARTNER_GUARANTEE_REQUIRED',
      });
  }
}
