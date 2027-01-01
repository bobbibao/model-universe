import { Command } from '@nestjs/cqrs';
import type { Account, IProfileChange } from '../../../../domain/account.entity.js';

/** A signed-in person changes what their own profile says about them. */
export class UpdateProfileCommand extends Command<Account> {
  constructor(
    readonly userId: number,
    readonly change: IProfileChange,
  ) {
    super();
  }
}
