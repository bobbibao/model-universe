import { Command } from '@nestjs/cqrs';
import type { ListingCheck } from '../../../../domain/units/listing-qc.js';
import type { IRequestChange } from '../../../shared/services/request-change.interface.js';

export interface IUnitReview {
  readonly productId: number;
  readonly tickedChecks: readonly ListingCheck[];
  readonly notes: string;
}

/** The checks before a unit the shop bought may go into stock. Another review takes the place of the last one. */
export class ReviewUnitCommand extends Command<void> {
  constructor(
    readonly change: IRequestChange,
    readonly review: IUnitReview,
  ) {
    super();
  }
}
