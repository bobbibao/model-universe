import { Command } from '@nestjs/cqrs';
import type { IRequestChange } from '../../../shared/services/request-change.interface.js';
import type { IVerifiedTransfer } from '../../../buybacks/commands/settle-buyback/settle-buyback.command.js';

/** The customer paid what the sale of their unit did not cover. Safe to repeat. */
export class RepayDisposalCommand extends Command<void> {
  constructor(
    readonly change: IRequestChange,
    readonly transfer: IVerifiedTransfer,
  ) {
    super();
  }
}
