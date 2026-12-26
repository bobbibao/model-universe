import { Command } from '@nestjs/cqrs';
import type { IPartnerApplication } from '../../../../domain/partners/partner-application.js';
import type { IPartnerChange } from '../../services/partner.changer.js';

/** The seller corrects an application that is not approved yet; it is reviewed again from the start. */
export class ReviseApplicationCommand extends Command<void> {
  constructor(
    readonly change: IPartnerChange,
    readonly application: IPartnerApplication,
    readonly evidenceIds: readonly number[],
  ) {
    super();
  }
}
