import { Command } from '@nestjs/cqrs';
import type { IPayoutAccount } from '../../../../domain/partners/partner-application.js';
import type { IPartnerChange } from '../../services/partner.changer.js';

/** The seller wants to be paid to another account. Selling stops until an admin checked it. */
export class RequestBankChangeCommand extends Command<void> {
  constructor(
    readonly change: IPartnerChange,
    readonly bank: IPayoutAccount,
    readonly evidenceIds: readonly number[],
    readonly reason: string,
  ) {
    super();
  }
}
