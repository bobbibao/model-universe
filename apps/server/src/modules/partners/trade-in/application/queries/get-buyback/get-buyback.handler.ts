import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { NotFoundError } from '#common/domain/errors.js';
import { type Buyback, buybackCode } from '../../../domain/buyback.entity.js';
import { failedChecks, isReviewValid } from '../../../domain/listing-qc.js';
import { BUYBACK_REPOSITORY, type IBuybackRepository } from '../../ports/buyback.repository.interface.js';
import { CATALOG, type ICatalog, type ICatalogProduct } from '../../ports/catalog.interface.js';
import { EVIDENCE_STORE, type IEvidenceStore } from '../../ports/evidence.store.interface.js';
import {
  type IListingReviewRepository,
  LISTING_REVIEW_REPOSITORY,
} from '../../ports/listing-review.repository.interface.js';
import { type IShopRecords, SHOP_RECORDS } from '../../ports/shop-records.interface.js';
import { type ITradeInOptions, TRADE_IN_OPTIONS } from '../../ports/trade-in-options.interface.js';
import { type IBuybackView, toBuybackSummary } from '../buyback.view.js';
import { GetBuybackQuery } from './get-buyback.query.js';

@QueryHandler(GetBuybackQuery)
export class GetBuybackHandler implements IQueryHandler<GetBuybackQuery> {
  constructor(
    @Inject(BUYBACK_REPOSITORY) private readonly buybacks: IBuybackRepository,
    @Inject(CATALOG) private readonly catalog: ICatalog,
    @Inject(EVIDENCE_STORE) private readonly evidence: IEvidenceStore,
    @Inject(LISTING_REVIEW_REPOSITORY) private readonly reviews: IListingReviewRepository,
    @Inject(SHOP_RECORDS) private readonly records: IShopRecords,
    @Inject(TRADE_IN_OPTIONS) private readonly options: ITradeInOptions,
  ) {}

  async execute({ requestId, ownerUserId }: GetBuybackQuery): Promise<IBuybackView> {
    const isForAdmin = ownerUserId === undefined;
    const buyback = await this.buybacks.find(requestId);
    if (!buyback || (!isForAdmin && buyback.props.userId !== ownerUserId))
      throw new NotFoundError('Buyback request not found.');
    const { userId, referenceProductId, tradeProductId } = buyback.props;
    const [events, evidence, inspectionEvidence, payout, reference, traded] = await Promise.all([
      this.buybacks.listEvents(requestId),
      this.evidence.list({ purpose: 'buyback', entityId: requestId }, userId),
      this.evidence.list({ purpose: 'buyback_inspection', entityId: requestId }),
      this.buybacks.findPayout({ buybackRequestId: requestId }),
      this.findProduct(referenceProductId),
      this.findProduct(tradeProductId),
    ]);
    const { owedByCustomerVnd } = buyback;
    const account = isForAdmin ? null : this.options.receivingAccount;
    return {
      ...toBuybackSummary(buyback),
      events,
      evidence,
      inspectionEvidence,
      payout,
      referenceProduct: reference && {
        id: reference.id,
        name: reference.name,
        sku: reference.sku,
        priceVnd: reference.sellingPriceVnd ?? 0,
      },
      tradeProduct: traded && {
        id: traded.id,
        name: traded.name,
        sku: traded.sku,
        priceVnd: traded.listPriceVnd,
        stock: traded.stock,
      },
      differenceTransfer:
        owedByCustomerVnd > 0 ? { amountVnd: owedByCustomerVnd, memo: buybackCode(requestId), account } : null,
      ...(isForAdmin && {
        customer: await this.records.findCustomer(userId),
        ...(await this.listingState(buyback)),
      }),
    };
  }

  private async findProduct(id: number | null): Promise<ICatalogProduct | null> {
    return id === null ? null : this.catalog.findProduct(id);
  }

  /** A review that passed is void once the product changed; the next review records why. */
  private async listingState({ props }: Buyback): Promise<Required<Pick<IBuybackView, 'review' | 'listing'>>> {
    const review = await this.reviews.findLatest(props.id);
    const product = await this.findProduct(props.productId);
    const isChanged =
      review?.result === 'passed' &&
      review.invalidatedAt === null &&
      !isReviewValid(review, review.productId, await this.catalog.listingDigest(review.productId));
    return {
      review: review && {
        ...review,
        failed: failedChecks(review.checks),
        ...(isChanged && { invalidatedAt: new Date(), invalidatedReason: 'listing_changed' }),
      },
      listing: product && {
        id: product.id,
        sku: product.sku,
        isArchived: product.isArchived,
        stock: product.stock,
      },
    };
  }
}
