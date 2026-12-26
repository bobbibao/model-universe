import { Command } from '@nestjs/cqrs';
import type { IPartnerRequest } from '../../../../domain/partners/partner.entity.js';

/** A customer asks to sell in the shop. Safe to repeat. */
export class ApplyAsPartnerCommand extends Command<void> {
  constructor(readonly request: IPartnerRequest) {
    super();
  }
}
