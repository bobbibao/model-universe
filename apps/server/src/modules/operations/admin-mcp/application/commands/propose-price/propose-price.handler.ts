import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ConflictError } from '#common/domain/errors.js';
import { ProductChangesFacade } from '../../../../../catalog/products/index.js';
import type { IRecordedChange } from '../../services/change.recorder.js';
import { Proposer } from '../../services/proposer.js';
import { ProposePriceCommand } from './propose-price.command.js';

@CommandHandler(ProposePriceCommand)
export class ProposePriceHandler implements ICommandHandler<ProposePriceCommand> {
  constructor(
    private readonly proposer: Proposer,
    private readonly products: ProductChangesFacade,
  ) {}

  execute({ proposal, requester }: ProposePriceCommand): Promise<IRecordedChange> {
    const { productId, sellingPriceVnd, expectedSellingPriceVnd, why } = proposal;
    const request = { ...requester, kind: 'propose_price', input: proposal } as const;
    return this.proposer.propose(request, { productId, why }, async () => {
      const { before, after } = await this.products.checkPrice(productId, sellingPriceVnd);
      if (before.sellingPriceVnd !== expectedSellingPriceVnd)
        throw new ConflictError('The price changed. Read the product again.', { reason: 'PRICE_CHANGED' });
      return { kind: 'price', before, after };
    });
  }
}
