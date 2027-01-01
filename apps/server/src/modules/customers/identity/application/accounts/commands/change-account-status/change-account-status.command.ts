import { Command } from '@nestjs/cqrs';
import type { Account } from '../../../../domain/account.entity.js';

/** An admin locks or unlocks another account. */
export class ChangeAccountStatusCommand extends Command<Account> {
  constructor(
    readonly userId: number,
    readonly isActive: boolean,
    readonly actorUserId: number,
    readonly ownerEmail: string | undefined,
  ) {
    super();
  }
}
