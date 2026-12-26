import { Command } from '@nestjs/cqrs';
import type { ICostProfileRecord } from '../../../domain/unit-cost.js';

/** From now on profit is computed with these costs; the ones approved before are retired. */
export class ApproveCostsCommand extends Command<ICostProfileRecord> {
  constructor(
    readonly costProfileId: number,
    readonly userId: number,
  ) {
    super();
  }
}
