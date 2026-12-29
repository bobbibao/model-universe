import { Command } from '@nestjs/cqrs';

/** Ends a connection at once. An admin ends their own, the owner of the shop any. */
export class WithdrawConnectionCommand extends Command<void> {
  constructor(
    readonly connectionId: number,
    readonly actor: { readonly userId: number; readonly isOwner: boolean },
  ) {
    super();
  }
}
