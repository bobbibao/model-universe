import { Command } from '@nestjs/cqrs';

export interface ICaughtUpPoints {
  readonly orders: number;
  readonly points: number;
}

/**
 * An admin rewards the purchases completed before the loyalty policy was approved; approving it rewards nothing by
 * itself. Safe to repeat.
 */
export class CatchUpPointsCommand extends Command<ICaughtUpPoints> {
  constructor(
    readonly staffUserId: number,
    readonly reason: string,
  ) {
    super();
  }
}
