import { Command } from '@nestjs/cqrs';
import type { Account, AccountRole } from '../../../../domain/accounts/account.entity.js';

/** An admin gives another account a role; it loses its scopes and is signed out everywhere. */
export class ChangeAccountRoleCommand extends Command<Account> {
  constructor(
    readonly userId: number,
    readonly role: AccountRole,
    readonly actorUserId: number,
    readonly ownerEmail: string | undefined,
  ) {
    super();
  }
}
