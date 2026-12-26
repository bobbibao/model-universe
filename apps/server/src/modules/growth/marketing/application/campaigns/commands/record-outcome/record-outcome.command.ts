import { Command } from '@nestjs/cqrs';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IMeasuredOutcome } from '../../../../domain/campaigns/outcome.js';

/** `true` when the agent has to ask again before it uses this capability. */
export class RecordOutcomeCommand extends Command<boolean> {
  constructor(
    readonly outcome: IMeasuredOutcome,
    readonly transaction: ITransaction,
  ) {
    super();
  }
}
