import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { partnerDecidedEvent } from '#events/marketplace.events.js';
import { PartnerChanger } from '../../services/partner.changer.js';
import { SellerObligations } from '../../services/seller-obligations.js';
import { DecideBankChangeCommand } from './decide-bank-change.command.js';

@CommandHandler(DecideBankChangeCommand)
export class DecideBankChangeHandler implements ICommandHandler<DecideBankChangeCommand> {
  constructor(
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly changer: PartnerChanger,
    private readonly obligations: SellerObligations,
  ) {}

  execute({ change, isVerified, reason }: DecideBankChangeCommand): Promise<void> {
    const action = isVerified ? 'verify_bank_change' : 'reject_bank_change';
    return this.changer.changeAny(change, async (partner, transaction) => {
      const { bank, evidenceIds } = partner.decideBankChange(isVerified, new Date());
      const { id: partnerId, userId: sellerUserId, version, status } = partner.props;
      if (isVerified) await this.obligations.assertNone(partnerId, transaction);
      const decided = { partnerId, sellerUserId, version, decision: action, status, reason } as const;
      await this.events.publish([partnerDecidedEvent.of(decided)], { transaction });
      return { action, details: { reason, bank, evidenceIds } };
    });
  }
}
