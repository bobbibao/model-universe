import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import type { Buyback } from '../../../../domain/buybacks/buyback.entity.js';
import type { Pawn } from '../../../../domain/pawns/pawn.entity.js';
import { type ITradeProduct, TradeProductsFacade } from '../../../../../../catalog/products/index.js';
import { BuybackChanger } from '../../../buybacks/services/buyback.changer.js';
import { missingForSale } from '../../services/listing-readiness.js';
import { ListingReviewChecker } from '../../services/listing-review.checker.js';
import { PawnChanger } from '../../../pawns/services/pawn.changer.js';
import type { IStepNote } from '../../../shared/services/request-change.interface.js';
import { PublishUnitCommand } from './publish-unit.command.js';

@CommandHandler(PublishUnitCommand)
export class PublishUnitHandler implements ICommandHandler<PublishUnitCommand> {
  constructor(
    private readonly products: TradeProductsFacade,
    private readonly buybacks: BuybackChanger,
    private readonly pawns: PawnChanger,
    private readonly reviews: ListingReviewChecker,
  ) {}

  execute({ service, change }: PublishUnitCommand): Promise<void> {
    return service === 'buyback'
      ? this.buybacks.change(change, (buyback, transaction) => this.publishBuyback(buyback, transaction))
      : this.pawns.change(change, (pawn, transaction) => this.publishPawn(pawn, transaction));
  }

  private async publishBuyback(buyback: Buyback, transaction: ITransaction): Promise<IStepNote> {
    const product = await this.lockStocked(buyback, transaction);
    if (!product.isArchived) throw new ConflictError('The unit is on sale already.');
    const isReviewed = await this.reviews.isPassed(buyback.props.id, product.id, transaction);
    return this.putOnSale(buyback, product, isReviewed ? [] : ['QC'], transaction);
  }

  private async publishPawn(pawn: Pawn, transaction: ITransaction): Promise<IStepNote> {
    const product = await this.lockStocked(pawn, transaction);
    pawn.assertBecomes(product);
    return this.putOnSale(pawn, product, [], transaction);
  }

  private async lockStocked(
    { props: { productId } }: Buyback | Pawn,
    transaction: ITransaction,
  ): Promise<ITradeProduct> {
    const product = productId === null ? null : await this.products.lock(productId, transaction);
    if (product?.partnerId !== null) throw new ConflictError('Take the unit into stock before it goes on sale.');
    return product;
  }

  private async putOnSale(
    request: Buyback | Pawn,
    product: ITradeProduct,
    missing: readonly string[],
    transaction: ITransaction,
  ): Promise<IStepNote> {
    const problems = [...missing, ...missingForSale(product)];
    if (problems.length > 0)
      throw new ConflictError(`The unit cannot go on sale yet: ${problems.join(', ')}.`, { reason: 'PUBLISH_BLOCKED' });
    await this.products.putOnSale(product.id, transaction);
    request.publish();
    return { action: 'published', details: { productId: product.id, sku: product.sku } };
  }
}
