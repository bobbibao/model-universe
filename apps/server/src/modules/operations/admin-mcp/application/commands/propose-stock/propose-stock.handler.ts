import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { StockFacade } from '../../../../../catalog/inventory/index.js';
import type { IRecordedChange } from '../../services/change.recorder.js';
import { Proposer } from '../../services/proposer.js';
import { ProposeStockCommand } from './propose-stock.command.js';

@CommandHandler(ProposeStockCommand)
export class ProposeStockHandler implements ICommandHandler<ProposeStockCommand> {
  constructor(
    private readonly proposer: Proposer,
    private readonly stocks: StockFacade,
  ) {}

  execute({ proposal, requester }: ProposeStockCommand): Promise<IRecordedChange> {
    const { productId, stock, expectedStock, reason: stockReason, why } = proposal;
    const request = { ...requester, kind: 'propose_stock', input: proposal } as const;
    return this.proposer.propose(request, { productId, why }, async () => {
      const checked = await this.stocks.checkCount({ productId, stock, expectedStock });
      return { kind: 'stock', before: { stock: checked.stockBefore }, after: { stock: checked.stock }, stockReason };
    });
  }
}
