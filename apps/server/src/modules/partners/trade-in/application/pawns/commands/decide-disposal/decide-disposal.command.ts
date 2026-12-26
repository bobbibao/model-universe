import { Command } from '@nestjs/cqrs';
import type { ISurplusAccount } from '../../../../domain/pawns/pawn-disposal.policy.js';
import type { IRequestChange } from '../../../shared/services/request-change.interface.js';

export type DisposalDecision =
  | { readonly decision: 'withdraw'; readonly reason: string }
  | {
      readonly decision: 'accept';
      /** Scans of the signed statement. */
      readonly evidenceIds: readonly number[];
      /** The customer knows that interest goes on until everything is settled. */
      readonly isAccrualAcknowledged: boolean;
      /** Where the surplus goes, when there is one. */
      readonly payoutAccount: ISurplusAccount | null;
    };

/** The customer signs the statement about the sale of their unit, or refuses it. */
export class DecideDisposalCommand extends Command<void> {
  constructor(
    readonly change: IRequestChange,
    readonly decision: DisposalDecision,
  ) {
    super();
  }
}
