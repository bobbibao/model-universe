import { Command } from '@nestjs/cqrs';
import type { TradeInService } from '../../../domain/trade-in-asset.js';
import type { IRequestChange } from '../../services/request-change.interface.js';

/** Puts a unit that was taken into stock on sale. */
export class PublishUnitCommand extends Command<void> {
  constructor(
    readonly service: TradeInService,
    readonly change: IRequestChange,
  ) {
    super();
  }
}
