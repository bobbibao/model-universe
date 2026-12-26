import { Command } from '@nestjs/cqrs';
import type { PartnerDecision } from '../../../../domain/partners/partner.entity.js';
import type { IPartnerChange } from '../../services/partner.changer.js';

/** An admin reviews a seller, or changes how much they may sell. */
export class DecidePartnerCommand extends Command<void> {
  constructor(
    readonly change: IPartnerChange,
    readonly decision: PartnerDecision,
    readonly reason: string,
  ) {
    super();
  }
}
