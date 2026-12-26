import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { partnerReviewRequestedEvent } from '#events/marketplace.events.js';
import { EVIDENCE_STORE, type IEvidenceStore } from '../../../shared/ports/evidence.store.interface.js';
import { ListingRecorder } from '../../../listings/services/listing.recorder.js';
import { PartnerChanger } from '../../services/partner.changer.js';
import { SellerObligations } from '../../services/seller-obligations.js';
import { RequestBankChangeCommand } from './request-bank-change.command.js';

@CommandHandler(RequestBankChangeCommand)
export class RequestBankChangeHandler implements ICommandHandler<RequestBankChangeCommand> {
  constructor(
    @Inject(EVIDENCE_STORE) private readonly evidence: IEvidenceStore,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly changer: PartnerChanger,
    private readonly obligations: SellerObligations,
    private readonly listings: ListingRecorder,
  ) {}

  execute({ change, bank, evidenceIds, reason }: RequestBankChangeCommand): Promise<void> {
    const { actorUserId } = change;
    return this.changer.changeOwn(change, async (partner, transaction) => {
      partner.requestBankChange(bank, evidenceIds, reason, new Date());
      const { id: partnerId, userId, version } = partner.props;
      await this.obligations.assertNone(partnerId, transaction);
      await this.evidence.bind(evidenceIds, userId, 'partner_bank', partnerId, transaction);
      const action = 'bank_review_requested';
      await this.listings.hidePublished(partnerId, { actorUserId, action, details: { reason } }, transaction);
      await this.events.publish([partnerReviewRequestedEvent.of({ partnerId, version, subject: 'bank_change' })], {
        transaction,
      });
      return { action, details: { reason, bank, evidenceIds } };
    });
  }
}
