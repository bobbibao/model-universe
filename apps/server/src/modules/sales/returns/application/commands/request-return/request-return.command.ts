import { Command } from '@nestjs/cqrs';
import type { IWantedReturn } from '../../../domain/return.policy.js';

export interface IReturnWish {
  readonly orderId: number;
  readonly lines: readonly IWantedReturn[];
  readonly note: string | null;
  /** Files the customer uploaded; one has to be the video of opening the parcel. */
  readonly evidenceIds: readonly number[];
}

/** A customer wants to give back goods of a delivered order. Answers with the id of the return. */
export class RequestReturnCommand extends Command<number> {
  constructor(
    readonly customerUserId: number,
    readonly wish: IReturnWish,
  ) {
    super();
  }
}
