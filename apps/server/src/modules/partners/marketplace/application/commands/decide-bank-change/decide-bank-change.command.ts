import { Command } from '@nestjs/cqrs';
import type { IPartnerChange } from '../../services/partner.changer.js';

/** An admin compared the new payout account with its proof. */
export class DecideBankChangeCommand extends Command<void> {
  constructor(
    readonly change: IPartnerChange,
    readonly isVerified: boolean,
    readonly reason: string,
  ) {
    super();
  }
}
