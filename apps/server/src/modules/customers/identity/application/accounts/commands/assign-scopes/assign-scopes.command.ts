import { Command } from '@nestjs/cqrs';
import type { Account, AccountScope } from '../../../../domain/accounts/account.entity.js';

export interface IScopeAssignment {
  readonly userId: number;
  /** All the scopes the account has afterwards. */
  readonly scopes: readonly AccountScope[];
  readonly reason: string;
  readonly assignedByUserId: number;
}

/** The shop owner decides what another admin may do besides the everyday work, and where staff work. */
export class AssignScopesCommand extends Command<Account> {
  constructor(readonly assignment: IScopeAssignment) {
    super();
  }
}
