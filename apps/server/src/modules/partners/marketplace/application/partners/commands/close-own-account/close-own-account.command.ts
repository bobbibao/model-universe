import { Command } from '@nestjs/cqrs';
import type { IPartnerChange } from '../../services/partner.changer.js';

/** The seller stops selling for good. Their history and stock stay. */
export class CloseOwnAccountCommand extends Command<void> {
  constructor(
    readonly change: IPartnerChange,
    readonly reason: string,
  ) {
    super();
  }
}
