import { Command } from '@nestjs/cqrs';
import type { IClaim } from '../../../../domain/rewards/claim.entity.js';

export class UpdateClaimCommand extends Command<IClaim> {
  constructor(
    readonly claimId: number,
    readonly userId: number,
    readonly update:
      { readonly action: 'cancel' } | { readonly action: 'supplement'; readonly evidenceIds: readonly number[] },
  ) {
    super();
  }
}
