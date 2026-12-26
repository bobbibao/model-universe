import { Command } from '@nestjs/cqrs';
import type { Account, IProfileChange } from '../../../../domain/accounts/account.entity.js';

/** A signed-in person changes their own name, phone or address. */
export class UpdateProfileCommand extends Command<Account> {
  constructor(
    readonly userId: number,
    readonly change: IProfileChange,
  ) {
    super();
  }
}
