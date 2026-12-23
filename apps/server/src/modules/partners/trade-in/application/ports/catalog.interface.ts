import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { ICatalogPrices } from '../../domain/catalog-price.policy.js';
import type { IConditionNode, ItemType } from '../../domain/condition-case.policy.js';
import type { TradeInService } from '../../domain/trade-in-asset.js';

/** A product as trade-in needs it. */
export interface ICatalogProduct {
  readonly id: number;
  /** The seller; `null` for the shop's own goods. */
  readonly partnerId: number | null;
  readonly name: string;
  readonly sku: string;
  readonly slug: string;
  readonly imageUrl: string;
  readonly brandName: string;
  readonly modelCode: string | null;
  readonly condition: string;
  readonly modelFamilyId: number | null;
  readonly itemTypeKey: ItemType;
  readonly combinationKey: string | null;
  readonly listPriceVnd: number;
  /** S, and S of a used unit of the same product. */
  readonly sellingPriceVnd: number | null;
  readonly preownedPriceVnd: number | null;
  readonly priceApprovedAt: Date | null;
  /** The shop may price buyback and pawn with it. */
  readonly isServiceReference: boolean;
  readonly needsReview: boolean;
  readonly isAvailable: boolean;
  readonly isArchived: boolean;
  /** Customers can see it. */
  readonly isListed: boolean;
  readonly stock: number;
}

export interface IModelFamily {
  readonly id: number;
  readonly modelCode: string | null;
}

/** A product for a combination of conditions the catalog did not have. */
export interface INewVariant {
  readonly modelFamilyId: number;
  /** Lends its picture and the start of its SKU. */
  readonly baseProductId: number;
  readonly itemType: ItemType;
  readonly conditionNodeIds: readonly number[];
  readonly combinationKey: string;
  readonly prices: ICatalogPrices;
  readonly approvedByUserId: number;
}

/** Where a unit in stock came from. */
export interface IStockSource {
  readonly type: TradeInService;
  readonly id: number;
}

export interface IStockIntake {
  readonly productId: number;
  readonly source: IStockSource;
  readonly unitCostVnd: number;
  readonly actorUserId: number;
  /** The proof that the shop owns the unit, when it is recorded with the product. */
  readonly ownershipReference: string | null;
}

/** The products, conditions and stock of the shop. Their own modules take over behind this port. */
export interface ICatalog {
  /** Definitions and identities of products change one at a time. */
  lockIdentities(transaction: ITransaction): Promise<void>;
  conditionNodes(transaction?: ITransaction): Promise<ReadonlyMap<number, IConditionNode>>;
  /** Marks conditions as used, so nobody deletes them. */
  rememberConditions(
    nodeIds: readonly number[],
    user: { readonly type: TradeInService | 'product'; readonly id: number },
    transaction: ITransaction,
  ): Promise<void>;
  findProduct(id: number, transaction?: ITransaction): Promise<ICatalogProduct | null>;
  lockProduct(id: number, transaction: ITransaction): Promise<ICatalogProduct | null>;
  findByCombination(combinationKey: string, transaction?: ITransaction): Promise<ICatalogProduct | null>;
  /** The oldest product of the model. */
  findFirstOfFamily(modelFamilyId: number, transaction: ITransaction): Promise<ICatalogProduct | null>;
  /** One of the shop's own models. */
  findFamily(id: number, transaction?: ITransaction): Promise<IModelFamily | null>;
  addVariant(variant: INewVariant, transaction: ITransaction): Promise<ICatalogProduct>;
  /** Photos, price, SKU and condition: what a review before the sale is about. */
  listingDigest(productId: number, transaction?: ITransaction): Promise<string>;
  /** The product a unit was taken into stock as. */
  findIntake(source: IStockSource, transaction: ITransaction): Promise<number | null>;
  /** Adds one unit; it stays hidden until it is published. */
  takeIn(intake: IStockIntake, transaction: ITransaction): Promise<void>;
  putOnSale(productId: number, transaction: ITransaction): Promise<void>;
  /** Hides a product somebody else may own. */
  quarantine(productId: number, transaction: ITransaction): Promise<void>;
  /** Hands one unit over in a trade. */
  handOver(productId: number, transaction: ITransaction): Promise<void>;
}

export const CATALOG = Symbol('CATALOG');
