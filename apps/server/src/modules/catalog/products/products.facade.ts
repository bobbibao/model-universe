import { Inject, Injectable } from '@nestjs/common';
import {
  type IListing,
  type IListingRating,
  type IListingRepository,
  LISTING_REPOSITORY,
} from './application/products/listing.repository.interface.js';
import { QueryBus } from '@nestjs/cqrs';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError, InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import {
  type IPriceSearch,
  type IProductPricesRepository,
  PRODUCT_PRICES_REPOSITORY,
} from './application/sale-items/product-prices.repository.interface.js';
import {
  type IReceivableProductRepository,
  type IUnitReceipt,
  RECEIVABLE_PRODUCT_REPOSITORY,
} from './application/sale-items/receivable-product.repository.interface.js';
import {
  type IProductName,
  type ISaleItemRepository,
  type IStockChange,
  SALE_ITEM_REPOSITORY,
} from './application/sale-items/sale-item.repository.interface.js';
import {
  type IProductPlacement,
  type IProductPlacementRepository,
  PRODUCT_PLACEMENT_REPOSITORY,
} from './application/sale-items/product-placement.repository.interface.js';
import {
  type ICataloguedProduct,
  type IPhotographedFilter,
  type IPhotographedProduct,
  type IPromotedProductReader,
  PROMOTED_PRODUCT_READER,
} from './application/sale-items/promoted-product.reader.interface.js';
import type { IFilterChoices, ShopSort } from './application/search/product.catalog.interface.js';
import type { IShelfFilter, IShelfSort } from './application/search/product.shelf.interface.js';
import type { IProductSalePrice, ISalePrices } from './application/sale-items/sale-prices.interface.js';
import { GetProductFiltersQuery } from './application/search/queries/get-product-filters/get-product-filters.query.js';
import { GetProductPageQuery } from './application/search/queries/get-product-page/get-product-page.query.js';
import {
  type IProductSearch,
  ListProductsQuery,
} from './application/search/queries/list-products/list-products.query.js';
import { ListShelfQuery } from './application/search/queries/list-shelf/list-shelf.query.js';
import { type IProductReader, PRODUCT_READER } from './application/products/product.reader.interface.js';
import { GetProductQuery } from './application/products/queries/get-product/get-product.query.js';
import type { IProductView } from './application/products/queries/product.view.js';
import type {
  IAdminProductCard,
  IProductCard,
  IProductPageView,
} from './application/search/queries/product-card.view.js';
import { SalePricesRegistry } from './application/sale-items/sale-prices.registry.js';
import { assertReceivable, assertTransferable, assertUnitReceivable } from './domain/sale-items/receiving.policy.js';
import { contentVersionOf } from './domain/products/product-content.js';
import type { IPriceCounts, IProductPrices } from './domain/sale-items/product-prices.js';
import type { ISaleItem } from './domain/sale-items/sale-item.js';

const byId = (items: readonly ISaleItem[]): ReadonlyMap<number, ISaleItem> =>
  new Map(items.map((item) => [item.id, item]));

export interface IStaffProduct extends IProductView, IProductSalePrice {
  /** For whoever changes what it says: `ProductChangesFacade` refuses to write over something newer. */
  readonly contentVersion: string;
}

/** What other modules may ask of products. */
@Injectable()
export class ProductsFacade {
  constructor(
    @Inject(SALE_ITEM_REPOSITORY) private readonly items: ISaleItemRepository,
    @Inject(RECEIVABLE_PRODUCT_REPOSITORY) private readonly receivable: IReceivableProductRepository,
    @Inject(PRODUCT_PRICES_REPOSITORY) private readonly prices: IProductPricesRepository,
    @Inject(PRODUCT_PLACEMENT_REPOSITORY) private readonly placements: IProductPlacementRepository,
    @Inject(LISTING_REPOSITORY) private readonly listings: IListingRepository,
    @Inject(PROMOTED_PRODUCT_READER) private readonly promoted: IPromotedProductReader,
    @Inject(PRODUCT_READER) private readonly reader: IProductReader,
    private readonly salePrices: SalePricesRegistry,
    private readonly queryBus: QueryBus,
  ) {}

  /** `pricing` calls this at startup: it knows the products, not the other way round. */
  readSalePricesFrom(prices: ISalePrices): void {
    this.salePrices.register(prices);
  }

  /** What the shop shows its customers, the same as over HTTP; without a sort the best matches of a text come first. */
  listForCustomers(search: IProductSearch, page: IPageRequest, sort?: ShopSort): Promise<IPage<IProductCard>> {
    return this.queryBus.execute(new ListProductsQuery(search, page, sort));
  }

  /** The page of one product, by id, public UUID or slug, with the other conditions of its model. */
  getForCustomers(key: number | string): Promise<IProductPageView> {
    return this.queryBus.execute(new GetProductPageQuery(key));
  }

  /** Every product as staff see it, hidden ones too. */
  listForStaff(filter: IShelfFilter, sort: IShelfSort, page: IPageRequest): Promise<IPage<IAdminProductCard>> {
    return this.queryBus.execute(new ListShelfQuery(filter, sort, page));
  }

  /** One product with everything staff see, its cost and supplier included. */
  async getForStaff(productId: number): Promise<IStaffProduct> {
    const product = await this.queryBus.execute(new GetProductQuery(productId));
    const price = (await this.salePrices.prices.salePrices([product])).get(productId);
    if (!price) throw new Error(`Product ${productId} has no sale price.`);
    return { ...product, ...price, contentVersion: contentVersionOf(product) };
  }

  /** Before a picture is taken away: those of the addresses that a product still shows. */
  findShownPictures(urls: readonly string[]): Promise<ReadonlySet<string>> {
    return this.reader.findShownPictures(urls);
  }

  /** The brands, scales and prices there are. */
  listFilterChoices(): Promise<IFilterChoices> {
    return this.queryBus.execute(new GetProductFiltersQuery());
  }

  /** By product id; an unknown id is missing. Also finds what is no longer sold, see `isSellable`. */
  async findSaleItems(
    productIds: readonly number[],
    transaction?: ITransaction,
  ): Promise<ReadonlyMap<number, ISaleItem>> {
    return byId(await this.items.find(productIds, transaction));
  }

  /** Every model of the shop itself, not of partners, that customers can buy now. */
  listOwnOnSale(): Promise<ISaleItem[]> {
    return this.items.listOwnOnSale();
  }

  /** Like `findSaleItems`, and nobody else changes price, state or stock of these products until the transaction ends. */
  async lockSaleItems(
    productIds: readonly number[],
    transaction: ITransaction,
  ): Promise<ReadonlyMap<number, ISaleItem>> {
    return byId(await this.items.lock(productIds, transaction));
  }

  /** The id and name behind each SKU, whatever the state of the product; an unknown one is missing. */
  findNamesBySku(skus: readonly string[], transaction?: ITransaction): Promise<ReadonlyMap<string, IProductName>> {
    return this.items.findNames(skus, transaction);
  }

  /** For posts and ads: products with all their photos, by name. */
  listPhotographed(filter: IPhotographedFilter, transaction?: ITransaction): Promise<IPhotographedProduct[]> {
    return this.promoted.listPhotographed(filter, transaction);
  }

  /** For the rules of promotions: the whole catalog, archived products included, by id. */
  listCatalogued(transaction: ITransaction): Promise<ICataloguedProduct[]> {
    return this.promoted.listCatalogued(transaction);
  }

  /** What customers review, by the id of any of its products; an unknown id is missing. */
  findListings(productIds: readonly number[]): Promise<ReadonlyMap<number, IListing>> {
    return this.listings.findOf(productIds);
  }

  /** Only for `engagement`: what the reviews of a listing add up to. */
  saveRating(listingId: number, rating: IListingRating, transaction: ITransaction): Promise<void> {
    return this.listings.saveRating(listingId, rating, transaction);
  }

  /** The product under which these goods are sold now: another one after two entries of the same goods were merged. */
  async currentIdOf(productId: number, transaction: ITransaction): Promise<number> {
    return (await this.items.findMergedInto(productId, transaction)) ?? productId;
  }

  /** Only for `inventory`, which writes the stock ledger with it. Other modules use `StockFacade`. */
  changeStock(change: IStockChange, transaction: ITransaction): Promise<number | null> {
    return this.items.changeStock(change, transaction);
  }

  /**
   * Only for `inventory`: checks that goods may come in as these products, locks them and keeps the price of this receipt
   * as their latest cost. The stock changes through the ledger.
   */
  async recordReceipt(
    lines: readonly { readonly productId: number; readonly importPriceVnd: number }[],
    transaction: ITransaction,
  ): Promise<void> {
    const products = await this.receivable.lock(
      lines.map(({ productId }) => productId),
      transaction,
    );
    if (products.length !== lines.length)
      throw new InvalidRequestError('A product does not exist.', { reason: 'PRODUCT_NOT_FOUND' });
    products.forEach(assertReceivable);
    for (const { productId, importPriceVnd } of lines)
      await this.receivable.saveImportPrice(productId, importPriceVnd, transaction);
  }

  /** The same for one unit of a customer. */
  async recordUnitReceipt(receipt: IUnitReceipt, transaction: ITransaction): Promise<void> {
    const [product] = await this.receivable.lock([receipt.productId], transaction);
    if (!product) throw new InvalidRequestError('The product does not exist.', { reason: 'PRODUCT_NOT_FOUND' });
    assertUnitReceivable(product);
    await this.receivable.saveUnitReceipt(receipt, transaction);
  }

  /** The same for units that turned out to be in another condition. They keep their cost, which is answered. */
  async recordTransfer(
    { fromProductId, toProductId }: { readonly fromProductId: number; readonly toProductId: number },
    transaction: ITransaction,
  ): Promise<number> {
    const products = await this.receivable.lock([fromProductId, toProductId], transaction);
    const from = products.find(({ id }) => id === fromProductId);
    const to = products.find(({ id }) => id === toProductId);
    if (!from || !to) throw new NotFoundError('The product was not found.');
    assertTransferable(from, to);
    await this.receivable.saveImportPrice(toProductId, from.importPriceVnd, transaction);
    return from.importPriceVnd;
  }

  /** Only for `pricing`: the shop's own products with their prices, by id. */
  searchPrices(search: IPriceSearch): Promise<IPage<IProductPrices>> {
    return this.prices.search(search);
  }

  countPrices(): Promise<IPriceCounts> {
    return this.prices.count();
  }

  /** Only for `pricing`: one of the shop's own products, which nobody else changes until the transaction ends. */
  async lockPrices(productId: number, transaction: ITransaction): Promise<IProductPrices> {
    const product = await this.prices.lock(productId, transaction);
    if (!product) throw new NotFoundError('The product was not found.');
    const { partnerId, ...prices } = product;
    if (partnerId !== null)
      throw new ConflictError('A partner prices its own listing.', { reason: 'PARTNER_LISTING_REQUIRED' });
    return prices;
  }

  /** Only for `pricing`, after `lockPrices`: from now on the shop buys back at the price that follows from S. */
  approveSellingPrice(productId: number, approvedByUserId: number, transaction: ITransaction): Promise<void> {
    return this.prices.saveApproval({ productId, approvedByUserId, approvedAt: new Date() }, transaction);
  }

  /** Only for the gateway of the agent: whether these may be sold and where. Unknown ones are missing. */
  lockPlacements(skus: readonly string[], transaction: ITransaction): Promise<IProductPlacement[]> {
    return this.placements.lockBySku(skus, transaction);
  }

  /** After `lockPlacements`. */
  changePlacement(placement: IProductPlacement, transaction: ITransaction): Promise<void> {
    return this.placements.save(placement, transaction);
  }

  /** Whether a product names this supplier. */
  hasProductsOf(supplierId: number, transaction: ITransaction): Promise<boolean> {
    return this.receivable.hasAnyOfSupplier(supplierId, transaction);
  }
}
