import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';
import { guaranteeTransferRecordedEvent } from '#events/marketplace.events.js';
import { OrdersFacade } from '../../../../../../sales/orders/index.js';
import { PaymentsFacade } from '../../../../../../sales/payments/index.js';
import { type Guarantee, isGuaranteeReplay } from '../../../../domain/guarantee.entity.js';
import { isSamePayoutAccount } from '../../../../domain/partner-application.js';
import { GUARANTEE_REPOSITORY, type IGuaranteeRepository } from '../../guarantee.repository.interface.js';
import { type IListingRepository, LISTING_REPOSITORY } from '../../../listings/listing.repository.interface.js';
import { type ILockedListing, ListingLocker } from '../../../listings/listing.locker.js';
import { type IRefundChecks, RecordGuaranteeTransferCommand } from './record-guarantee-transfer.command.js';

/** Lock order: bank reference, seller, listing. */
@CommandHandler(RecordGuaranteeTransferCommand)
export class RecordGuaranteeTransferHandler implements ICommandHandler<RecordGuaranteeTransferCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(GUARANTEE_REPOSITORY) private readonly guarantees: IGuaranteeRepository,
    @Inject(LISTING_REPOSITORY) private readonly listings: IListingRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly orders: OrdersFacade,
    private readonly payments: PaymentsFacade,
    private readonly locker: ListingLocker,
  ) {}

  execute(command: RecordGuaranteeTransferCommand): Promise<void> {
    const { listingId, guaranteeId, transfer } = command;
    const { kind, amountVnd, externalReference } = transfer;
    return this.unitOfWork.run(async (transaction) => {
      await this.payments.lockReference(externalReference, transaction);
      const locked = await this.locker.lock(listingId, transaction);
      const guarantees = await this.guarantees.list([listingId], transaction);
      const guarantee = guarantees.find(({ props }) => props.id === guaranteeId);
      if (!guarantee) throw new NotFoundError('The requested record was not found.');
      const known = await this.guarantees.findTransfer(externalReference, transaction);
      if (isGuaranteeReplay(known, guaranteeId, transfer)) return;
      if (await this.payments.isRecorded(externalReference, transaction))
        throw new ConflictError('This bank reference belongs to another transfer.', {
          reason: 'PAYMENT_REFERENCE_REUSED',
        });

      guarantee.assertTakes(transfer);
      if (kind === 'refund') await this.assertMayGoBack(guarantee, locked, command.checks, transaction);
      await this.guarantees.addTransfer(guarantee, transfer, transaction);
      const sellerUserId = locked.partner.props.userId;
      const facts = { guaranteeId, listingId, sellerUserId, kind, amountVnd, externalReference };
      await this.events.publish([guaranteeTransferRecordedEvent.of(facts)], { transaction });
    });
  }

  /** Goods sold in an order need their settlement first; for others that were on sale an admin answers. */
  private async assertMayGoBack(
    { props }: Guarantee,
    { partner, listing }: ILockedListing,
    { isBankVerified, areObligationsSettled }: IRefundChecks,
    transaction: ITransaction,
  ): Promise<void> {
    const { listingId, terms } = props;
    if (listing.props.status !== 'hidden')
      throw new ConflictError('Hide the listing before its guarantee goes back.', {
        reason: 'PARTNER_GUARANTEE_TRANSFER',
      });
    if (
      (await this.orders.hasSales([listingId], transaction)) ||
      (!areObligationsSettled && (await this.listings.wasPublished(listingId, transaction)))
    )
      throw new ConflictError('Resolve sale and dispute obligations before returning this guarantee.', {
        reason: 'PARTNER_GUARANTEE_OBLIGATIONS',
      });
    if (!isBankVerified || !isSamePayoutAccount(terms.bank, partner.payoutAccount))
      throw new ConflictError('Verify the unchanged payout account accepted in these terms.', {
        reason: 'PARTNER_GUARANTEE_BANK',
      });
  }
}
