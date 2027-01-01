import { Command } from '@nestjs/cqrs';
import type { IWheelPrize, IWheelPrizeTerms } from '../../../../domain/points/wheel.policy.js';

export class ChangeWheelPrizeCommand extends Command<IWheelPrize> {
  constructor(
    readonly prizeId: number,
    readonly staffUserId: number,
    readonly terms: IWheelPrizeTerms,
  ) {
    super();
  }
}
