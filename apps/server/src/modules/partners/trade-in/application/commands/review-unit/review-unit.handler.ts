import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { StockFacade } from '../../../../../catalog/inventory/index.js';
import type { Buyback } from '../../../domain/buyback.entity.js';
import { combineChecks, failedChecks, type ISystemChecks } from '../../../domain/listing-qc.js';
import { BUYBACK_REPOSITORY, type IBuybackRepository } from '../../ports/buyback.repository.interface.js';
import { CATALOG, type ICatalog, type ICatalogProduct } from '../../ports/catalog.interface.js';
import { EVIDENCE_STORE, type IEvidenceStore } from '../../ports/evidence.store.interface.js';
import {
  type IListingReviewRepository,
  LISTING_REVIEW_REPOSITORY,
} from '../../ports/listing-review.repository.interface.js';
import { BuybackChanger } from '../../services/buyback.changer.js';
import { ReviewUnitCommand } from './review-unit.command.js';

@CommandHandler(ReviewUnitCommand)
export class ReviewUnitHandler implements ICommandHandler<ReviewUnitCommand> {
  constructor(
    @Inject(BUYBACK_REPOSITORY) private readonly buybacks: IBuybackRepository,
    @Inject(LISTING_REVIEW_REPOSITORY) private readonly reviews: IListingReviewRepository,
    @Inject(CATALOG) private readonly catalog: ICatalog,
    private readonly stock: StockFacade,
    @Inject(EVIDENCE_STORE) private readonly evidence: IEvidenceStore,
    private readonly changer: BuybackChanger,
  ) {}

  execute({ change, review }: ReviewUnitCommand): Promise<void> {
    const { productId, tickedChecks, notes } = review;
    return this.changer.change(change, async (buyback, transaction) => {
      const product = await this.catalog.lockProduct(productId, transaction);
      if (product?.partnerId !== null || (buyback.props.conditionCase && !product.combinationKey))
        throw new ConflictError('Choose the product of the same model and conditions.');
      buyback.assertBecomes(product);

      const checks = combineChecks(tickedChecks, await this.systemChecks(buyback, product, transaction));
      const result = failedChecks(checks).length === 0 ? 'passed' : 'failed';
      await this.reviews.add(
        {
          buybackRequestId: change.requestId,
          productId,
          checks,
          result,
          notes,
          reviewerUserId: change.actorUserId,
          reviewedAt: new Date(),
          listingDigest: await this.catalog.listingDigest(productId, transaction),
        },
        transaction,
      );
      buyback.recordReview();
      return { action: `qc_${result}`, details: { productId, checks, note: notes } };
    });
  }

  private async systemChecks(
    { props }: Buyback,
    product: ICatalogProduct,
    transaction: ITransaction,
  ): Promise<ISystemChecks> {
    const { id, inspection, finalOffer, ownershipTransferredAt } = props;
    const recordings = await this.evidence.list(
      { purpose: 'buyback_inspection', entityId: id },
      undefined,
      transaction,
    );
    const actions = new Set((await this.buybacks.listEvents(id, transaction)).map(({ action }) => action));
    return {
      QC01: inspection !== null,
      QC02: recordings.length > 0,
      QC06: finalOffer !== null && actions.has('accept'),
      // Also true for an even trade: it has the verified settlement in its history, but no transfer.
      QC07: ownershipTransferredAt !== null && actions.has('payout'),
      QC08: (await this.stock.findUnit({ type: 'buyback', id }, transaction)) === null,
      QC10: product.sellingPriceVnd !== null && product.priceApprovedAt !== null,
      QC16: true,
    };
  }
}
