import { Command } from '@nestjs/cqrs';
import type { IClaim } from '../../../../domain/claims/claim.entity.js';
import type { NewClaim } from '../../ports/claim.repository.interface.js';

/** A member asks points for an old purchase. The same claim again answers with the first one. */
export class SubmitClaimCommand extends Command<IClaim> {
  constructor(
    readonly claim: NewClaim,
    readonly evidenceIds: readonly number[],
  ) {
    super();
  }
}
