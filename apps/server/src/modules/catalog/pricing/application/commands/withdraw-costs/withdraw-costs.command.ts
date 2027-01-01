import { Command } from '@nestjs/cqrs';
import type { ICostProfileRecord } from '../../../domain/unit-cost.js';

/** Takes a draft back. Safe to repeat. */
export class WithdrawCostsCommand extends Command<ICostProfileRecord> {
  constructor(
    readonly costProfileId: number,
    readonly userId: number,
  ) {
    super();
  }
}
