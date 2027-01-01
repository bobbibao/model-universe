import { Command } from '@nestjs/cqrs';
import type { IFinding } from '../../../domain/return.entity.js';

export type ReturnReview =
  | { readonly decision: 'RECEIVED'; readonly findings: readonly IFinding[]; readonly note: string | null }
  | { readonly decision: 'REJECTED'; readonly note: string };

/** The goods arrived and were looked at, or the shop refuses the return. It changes no stock. */
export class ReviewReturnCommand extends Command<void> {
  constructor(
    readonly returnId: number,
    readonly adminUserId: number,
    readonly review: ReturnReview,
  ) {
    super();
  }
}
