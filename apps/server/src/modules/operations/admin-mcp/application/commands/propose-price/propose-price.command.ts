import { Command } from '@nestjs/cqrs';
import type { IRecordedChange, IRequester } from '../../services/change.recorder.js';

export interface IPriceProposal {
  readonly productId: number;
  /** S; the other prices follow from it. */
  readonly sellingPriceVnd: number;
  /** The one the application read; `null` for an older product without one. */
  readonly expectedSellingPriceVnd: number | null;
  readonly why: string;
}

/** A price nobody pays until an admin approves it. */
export class ProposePriceCommand extends Command<IRecordedChange> {
  constructor(
    readonly proposal: IPriceProposal,
    readonly requester: IRequester,
  ) {
    super();
  }
}
