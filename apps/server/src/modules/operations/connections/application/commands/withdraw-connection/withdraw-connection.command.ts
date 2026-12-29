import { Command } from '@nestjs/cqrs';
import type { Audience } from '../../../domain/connection-scope.js';

/** Ends a connection at once. Everybody ends their own, the owner of the shop also those of the admins. */
export class WithdrawConnectionCommand extends Command<void> {
  constructor(
    readonly connectionId: number,
    readonly actor: { readonly userId: number; readonly isOwner: boolean },
    readonly audience: Audience,
  ) {
    super();
  }
}
