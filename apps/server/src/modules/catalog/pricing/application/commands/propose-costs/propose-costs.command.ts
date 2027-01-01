import { Command } from '@nestjs/cqrs';
import type { ICostProfileRecord } from '../../../domain/unit-cost.js';
import type { INewCostProfile } from '../../ports/cost-profile.repository.interface.js';

/** Changes nothing until another admin approves it. */
export class ProposeCostsCommand extends Command<ICostProfileRecord> {
  constructor(readonly proposal: INewCostProfile) {
    super();
  }
}
