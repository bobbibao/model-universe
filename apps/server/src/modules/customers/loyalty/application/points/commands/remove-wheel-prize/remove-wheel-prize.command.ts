import { Command } from '@nestjs/cqrs';

/** What members won already stays theirs. */
export class RemoveWheelPrizeCommand extends Command<void> {
  constructor(
    readonly prizeId: number,
    readonly staffUserId: number,
  ) {
    super();
  }
}
