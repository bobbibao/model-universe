import { Command } from '@nestjs/cqrs';
import type { TradeInService } from '../../../../domain/shared/trade-in-asset.js';
import type { IRequestChange } from '../../../shared/services/request-change.interface.js';

export interface IStockReceipt {
  readonly productId: number;
  /** How the unit compares with the product. */
  readonly note: string;
}

/** A unit the shop owns becomes stock of a product. It stays hidden until it is published. Safe to repeat. */
export class TakeIntoStockCommand extends Command<void> {
  constructor(
    readonly service: TradeInService,
    readonly change: IRequestChange,
    readonly receipt: IStockReceipt,
  ) {
    super();
  }
}
