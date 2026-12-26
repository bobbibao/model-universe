import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type ITransaction, type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { StockFacade } from '../../../../../../catalog/inventory/index.js';
import type { Buyback } from '../../../../domain/buybacks/buyback.entity.js';
import type { Pawn } from '../../../../domain/pawns/pawn.entity.js';
import { type ITradeProduct, TradeProductsFacade } from '../../../../../../catalog/products/index.js';
import { BuybackChanger } from '../../../buybacks/services/buyback.changer.js';
import { ListingReviewChecker } from '../../services/listing-review.checker.js';
import { PawnChanger } from '../../../pawns/services/pawn.changer.js';
import type { IRequestChanger } from '../../../shared/services/request-change.interface.js';
import { TakeIntoStockCommand } from './take-into-stock.command.js';

@CommandHandler(TakeIntoStockCommand)
export class TakeIntoStockHandler implements ICommandHandler<TakeIntoStockCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly products: TradeProductsFacade,
    private readonly stock: StockFacade,
    private readonly buybacks: BuybackChanger,
    private readonly pawns: PawnChanger,
    private readonly reviews: ListingReviewChecker,
  ) {}

  execute(command: TakeIntoStockCommand): Promise<void> {
    if (command.service === 'pawn')
      return this.receive(command, this.pawns, ({ props }) =>
        Promise.resolve({
          unitCostVnd: props.terms?.principalVnd ?? 0,
          ownershipReference: props.governance.titleTransfer?.reference ?? null,
          details: { acquisitionCostBasis: 'disbursed_principal' },
        }),
      );
    return this.receive(command, this.buybacks, async ({ props }, product, transaction) => {
      await this.reviews.assertPassed(props.id, product.id, transaction);
      // A traded unit costs its accepted price, as a unit that was paid in money.
      return { unitCostVnd: props.finalOffer?.amountVnd ?? 0, ownershipReference: null, details: {} };
    });
  }

  private receive<TRequest extends Buyback | Pawn>(
    { service, change, receipt }: TakeIntoStockCommand,
    changer: IRequestChanger<TRequest>,
    costOf: (
      request: TRequest,
      product: ITradeProduct,
      transaction: ITransaction,
    ) => Promise<{
      readonly unitCostVnd: number;
      readonly ownershipReference: string | null;
      readonly details: Readonly<Record<string, unknown>>;
    }>,
  ): Promise<void> {
    const { requestId, expectedVersion, actorUserId } = change;
    const { productId, note } = receipt;
    return this.unitOfWork.run(async (transaction) => {
      const request = await changer.lock(change, transaction);
      const isRepeated = request.props.productId === productId;
      if (isRepeated) return;
      request.assertVersion(expectedVersion);

      const product = await this.products.lock(productId, transaction);
      if (product?.partnerId !== null || product.needsReview || !product.isAvailable)
        throw new ConflictError('Choose the approved product of the same model and conditions.');
      request.assertBecomes(product);
      const { unitCostVnd, ownershipReference, details } = await costOf(request, product, transaction);
      if (!product.hasUploadedPhoto) throw new InvalidRequestError('Upload a real photo of the unit first.');
      const source = { type: service, id: requestId };
      await this.stock.takeInUnit({ source, productId, unitCostVnd, ownershipReference }, transaction);
      request.takeIntoStock(productId);
      const taken = { productId, sku: product.sku, condition: product, note, ...details };
      await changer.record(request, actorUserId, { action: 'intake', details: taken }, transaction);
    });
  }
}
