import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { guaranteeAcceptedEvent } from '#events/marketplace.events.js';
import { guaranteeMemo, type IGuaranteeTerms } from '../../../../domain/guarantees/guarantee.entity.js';
import { type IGuaranteeQuote, quoteGuarantee } from '../../../../domain/guarantees/guarantee.policy.js';
import { GUARANTEE_REPOSITORY, type IGuaranteeRepository } from '../../ports/guarantee.repository.interface.js';
import { type ILockedListing, ListingLocker } from '../../../listings/services/listing.locker.js';
import { AcceptGuaranteeCommand, type IAcceptedQuote } from './accept-guarantee.command.js';
import { PoliciesFacade } from '../../../../../../operations/policies/index.js';

@CommandHandler(AcceptGuaranteeCommand)
export class AcceptGuaranteeHandler implements ICommandHandler<AcceptGuaranteeCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(GUARANTEE_REPOSITORY) private readonly guarantees: IGuaranteeRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly locker: ListingLocker,
    private readonly policies: PoliciesFacade,
  ) {}

  execute({ listingId, sellerUserId, quote: accepted }: AcceptGuaranteeCommand): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      const locked = await this.locker.lock(listingId, transaction, sellerUserId);
      const earlier = await this.guarantees.list([listingId], transaction);
      const known = earlier.find(({ props }) => props.listingVersion === accepted.listingVersion);
      if (known) {
        known.assertSameTerms(accepted);
        return;
      }
      this.assertApproved(locked, accepted.listingVersion);
      if (earlier.some(({ isOpen }) => isOpen))
        throw new ConflictError('Resolve the previous guarantee before accepting revised terms.', {
          reason: 'PARTNER_GUARANTEE_HELD',
        });

      const quote = await this.currentQuote(locked, accepted, transaction);
      const id = await this.guarantees.nextId(transaction);
      const { partnerId, version: listingVersion } = locked.listing.props;
      const terms = this.termsOf(locked, quote);
      const guarantee = { id, listingId, partnerId, listingVersion, acceptedByUserId: sellerUserId, terms };
      await this.guarantees.add(guarantee, transaction);
      const amountVnd = quote.requiredVnd;
      const facts = { guaranteeId: id, listingId, sellerUserId, amountVnd, transferMemo: guaranteeMemo(id) };
      await this.events.publish([guaranteeAcceptedEvent.of(facts)], { transaction });
    });
  }

  private assertApproved({ partner, listing }: ILockedListing, acceptedVersion: number): void {
    const { status, version } = listing.props;
    if (!partner.canSell || status !== 'approved' || version !== acceptedVersion)
      throw new ConflictError('Review the current approved listing and verified account.', {
        reason: 'PARTNER_STATE_CHANGED',
      });
  }

  private async currentQuote(
    { listing }: ILockedListing,
    accepted: IAcceptedQuote,
    transaction: ITransaction,
  ): Promise<IGuaranteeQuote> {
    const quote = quoteGuarantee(await this.policies.findLatest('marketplace', transaction), listing.props);
    if (!quote)
      throw new ConflictError('An approved marketplace policy is required before this transaction.', {
        reason: 'POLICY_APPROVAL_REQUIRED',
      });
    if (quote.policyVersion !== accepted.policyVersion || quote.requiredVnd !== accepted.requiredVnd)
      throw new ConflictError('The guarantee quote changed.', { reason: 'PARTNER_STATE_CHANGED' });
    return quote;
  }

  private termsOf({ partner, listing }: ILockedListing, quote: IGuaranteeQuote): IGuaranteeTerms {
    const { priceVnd, stock: quantity, sku } = listing.props;
    return { ...quote, bank: partner.payoutAccount, priceVnd, quantity, sku, acceptedAt: new Date().toISOString() };
  }
}
