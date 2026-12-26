import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { partnerDecidedEvent } from '#events/marketplace.events.js';
import { ListingRecorder } from '../../../listings/services/listing.recorder.js';
import { PartnerChanger } from '../../services/partner.changer.js';
import { DecidePartnerCommand } from './decide-partner.command.js';

@CommandHandler(DecidePartnerCommand)
export class DecidePartnerHandler implements ICommandHandler<DecidePartnerCommand> {
  constructor(
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly changer: PartnerChanger,
    private readonly listings: ListingRecorder,
  ) {}

  execute({ change, decision, reason }: DecidePartnerCommand): Promise<void> {
    const { partnerId, actorUserId } = change;
    const { action } = decision;
    return this.changer.changeAny(change, async (partner, transaction) => {
      partner.decide(decision, new Date());
      const { userId: sellerUserId, version, status } = partner.props;
      if (action === 'suspend') {
        const details = { reason, sellerVersion: version };
        await this.listings.hidePublished(partnerId, { actorUserId, action: 'seller_suspended', details }, transaction);
      }
      const decided = { partnerId, sellerUserId, version, decision: action, status, reason };
      await this.events.publish([partnerDecidedEvent.of(decided)], { transaction });
      return { action, details: { reason, status, ...('limits' in decision && decision.limits) } };
    });
  }
}
