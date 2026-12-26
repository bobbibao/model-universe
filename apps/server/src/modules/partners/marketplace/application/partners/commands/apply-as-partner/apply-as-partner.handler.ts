import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { partnerReviewRequestedEvent } from '#events/marketplace.events.js';
import { Partner } from '../../../../domain/partners/partner.entity.js';
import { EVIDENCE_STORE, type IEvidenceStore } from '../../../shared/ports/evidence.store.interface.js';
import { type IPartnerRepository, PARTNER_REPOSITORY } from '../../ports/partner.repository.interface.js';
import { ApplyAsPartnerCommand } from './apply-as-partner.command.js';

@CommandHandler(ApplyAsPartnerCommand)
export class ApplyAsPartnerHandler implements ICommandHandler<ApplyAsPartnerCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(PARTNER_REPOSITORY) private readonly partners: IPartnerRepository,
    @Inject(EVIDENCE_STORE) private readonly evidence: IEvidenceStore,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  execute({ request }: ApplyAsPartnerCommand): Promise<void> {
    const { userId, application, evidenceIds } = request;
    return this.unitOfWork.run(async (transaction) => {
      await this.partners.lockApplicant(userId, transaction);
      const known = await this.partners.find({ userId }, transaction);
      if (known) {
        known.assertSameRequest(request);
        return;
      }
      const partnerId = await this.partners.nextId(transaction);
      const partner = Partner.apply(partnerId, request, new Date());
      const { version } = partner.props;
      await this.partners.add(partner, transaction);
      await this.evidence.bind(evidenceIds, userId, 'partner_verification', partnerId, transaction);
      const details = { version, application, evidenceIds, verificationConsent: true };
      await this.partners.addEvent({ partnerId, actorUserId: userId, action: 'submitted', details }, transaction);
      await this.events.publish([partnerReviewRequestedEvent.of({ partnerId, version, subject: 'application' })], {
        transaction,
      });
    });
  }
}
