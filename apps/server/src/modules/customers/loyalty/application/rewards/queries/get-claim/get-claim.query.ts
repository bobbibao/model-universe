import { Query } from '@nestjs/cqrs';
import type { IPrivateFile } from '../../../../../../catalog/media/index.js';
import type { IAccountContact } from '../../../../../identity/index.js';
import type { IClaim } from '../../../../domain/rewards/claim.entity.js';

/** A private photo the member uploaded; the media module hands it out. */
export type ClaimEvidence = Pick<IPrivateFile, 'id' | 'originalName' | 'mimeType' | 'sizeBytes' | 'createdAt'>;

export interface IClaimView extends IClaim {
  readonly evidence: readonly ClaimEvidence[];
  /** Only for staff. */
  readonly member: { readonly tier: string; readonly lifetime: number; readonly available: number } | null;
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
