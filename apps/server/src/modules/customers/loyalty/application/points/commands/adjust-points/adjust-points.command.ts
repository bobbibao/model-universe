import { Command } from '@nestjs/cqrs';
import type { ILedgerEntry } from '../../../../domain/points/ledger-entry.js';

export interface IPointsAdjustment {
  readonly userId: number;
  /** Below zero takes points away. */
  readonly pointsDelta: number;
  readonly reason: string;
  readonly requestKey: string;
}

/** An admin corrects the points a member can spend; the tier stays. Safe to repeat with the same request key. */
export class AdjustPointsCommand extends Command<ILedgerEntry> {
  constructor(
    readonly staffUserId: number,
    readonly adjustment: IPointsAdjustment,
  ) {
    super();
  }
}
