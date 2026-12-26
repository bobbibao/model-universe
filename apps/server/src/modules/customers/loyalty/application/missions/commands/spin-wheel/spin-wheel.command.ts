import { Command } from '@nestjs/cqrs';
import type { IDrawnPrize } from '../../../../domain/missions/daily-games.policy.js';
export type SpinResult = IDrawnPrize & { readonly couponCode: string | null };

/** The lucky wheel, once a day. */
export class SpinWheelCommand extends Command<SpinResult> {
  constructor(readonly userId: number) {
    super();
  }
}
