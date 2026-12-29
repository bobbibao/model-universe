import { Command } from '@nestjs/cqrs';
import type { AdjustmentReason } from '../../../../../catalog/inventory/index.js';
import type { IRecordedChange, IRequester } from '../../services/change.recorder.js';

export interface IStockProposal {
  readonly productId: number;
  /** What was counted. */
  readonly stock: number;
  /** What the application read. */
  readonly expectedStock: number;
  readonly reason: AdjustmentReason;
  readonly why: string;
}

/** A count that changes nothing until an admin approves it. */
export class ProposeStockCommand extends Command<IRecordedChange> {
  constructor(
    readonly proposal: IStockProposal,
    readonly requester: IRequester,
  ) {
    super();
  }
}
