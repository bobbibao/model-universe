import { Query } from '@nestjs/cqrs';
import type { IAccountContact } from '../../../../identity/index.js';
import type { IClaim } from '../../../domain/claim.entity.js';
import type { IClaimEvidence } from '../../ports/claim.repository.interface.js';

export interface IClaimView extends IClaim {
  readonly evidence: readonly IClaimEvidence[];
  /** Only for staff. */
  readonly customer: Pick<IAccountContact, 'name' | 'email' | 'phone'> | null;
}

/** A claim with its photos. For a member only an own one; staff see every claim. */
export class GetClaimQuery extends Query<IClaimView> {
  constructor(
    readonly claimId: number,
    readonly reader: 'staff' | { readonly userId: number },
  ) {
    super();
  }
}
