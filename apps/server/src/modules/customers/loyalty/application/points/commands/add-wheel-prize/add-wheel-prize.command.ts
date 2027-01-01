import { Command } from '@nestjs/cqrs';
import type { IWheelPrize, IWheelPrizeTerms } from '../../../../domain/points/wheel.policy.js';

export class AddWheelPrizeCommand extends Command<IWheelPrize> {
  constructor(
    readonly staffUserId: number,
    readonly terms: IWheelPrizeTerms,
  ) {
    super();
  }
}
