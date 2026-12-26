import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVIDENCE_STORE, type IEvidenceStore } from '../../../shared/ports/evidence.store.interface.js';
import { PartnerChanger } from '../../services/partner.changer.js';
import { ReviseApplicationCommand } from './revise-application.command.js';

@CommandHandler(ReviseApplicationCommand)
export class ReviseApplicationHandler implements ICommandHandler<ReviseApplicationCommand> {
  constructor(
    @Inject(EVIDENCE_STORE) private readonly evidence: IEvidenceStore,
    private readonly changer: PartnerChanger,
  ) {}

  execute({ change, application, evidenceIds }: ReviseApplicationCommand): Promise<void> {
    return this.changer.changeOwn(change, async (partner, transaction) => {
      partner.revise(application, evidenceIds);
      const { id, userId } = partner.props;
      await this.evidence.bind(evidenceIds, userId, 'partner_verification', id, transaction);
      return { action: 'revised', details: { application, evidenceIds, verificationConsent: true } };
    });
  }
}
