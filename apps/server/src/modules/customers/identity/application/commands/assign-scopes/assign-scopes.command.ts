import { Command } from '@nestjs/cqrs';
import type { Account, CommerceScope } from '../../../domain/account.entity.js';

export interface IScopeAssignment {
  readonly userId: number;
  /** All the scopes the admin has afterwards. */
  readonly scopes: readonly CommerceScope[];
  readonly reason: string;
  readonly actor: { readonly userId: number; readonly isOwner: boolean };
}

/** The shop owner decides what another admin may do besides the everyday work. */
export class AssignScopesCommand extends Command<Account> {
  constructor(readonly assignment: IScopeAssignment) {
    super();
  }
}
