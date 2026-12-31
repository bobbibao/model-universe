import { Command } from '@nestjs/cqrs';
import type { IWheelPrize } from '../../../../domain/points/wheel.policy.js';

export interface ISpinResult extends Pick<IWheelPrize, 'label' | 'prize'> {
  readonly prizeId: number;
  readonly couponCode: string | null;
}

/** The lucky wheel, once a day. */
export class SpinWheelCommand extends Command<ISpinResult> {
  constructor(readonly userId: number) {
    super();
  }
}
