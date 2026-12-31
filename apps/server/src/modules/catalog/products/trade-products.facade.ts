import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError } from '#common/domain/errors.js';
import { ConditionsFacade } from '../conditions/index.js';
import { type IProductRepository, PRODUCT_REPOSITORY } from './application/products/product.repository.interface.js';
import {
  type ITradeProductReader,
  TRADE_PRODUCT_READER,
} from './application/sale-items/trade-product.reader.interface.js';
import { ProductAdder } from './application/products/product.adder.js';
import type { Product } from './domain/products/product.entity.js';
import type { IModelIdentity, IProductSheet } from './domain/products/product-sheet.js';
import type { INewVariant, ITradeProduct } from './domain/sale-items/trade-product.js';

/** What a family from before today's catalog may not say. */
const UNKNOWN_IDENTITY = {
  description: null,
  descriptionEn: null,
  descriptionVi: null,
  categoryId: null,
  supplierId: null,
  weight: null,
  dimensions: null,
  packaging: null,
  modelKind: null,
};

/** A unit nobody has checked yet: staff describe it before it goes on sale. */
const UNCHECKED_UNIT: Omit<IProductSheet, keyof IModelIdentity | 'sku' | 'imageUrl' | 'receivedAt'> = {
  assemblyState: 'unassembled',
  boxCondition: null,
  conditionNote: null,
  conditionPercent: null,
  includedAccessories: [],
  missingAccessories: [],
  defects: [],
  images: [],
  inventoryStatus: 'available',
  isServiceReference: true,
  isFeatured: false,
};

/** What buyback, trade and pawn may ask of products. */
@Injectable()
export class TradeProductsFacade {
  constructor(
    @Inject(TRADE_PRODUCT_READER) private readonly reader: ITradeProductReader,
    @Inject(PRODUCT_REPOSITORY) private readonly products: IProductRepository,
    private readonly conditions: ConditionsFacade,
    private readonly adder: ProductAdder,
  ) {}

  find(id: number, transaction?: ITransaction): Promise<ITradeProduct | null> {
    return this.reader.find(id, { transaction });
  }

  /** The same, and nobody else changes the product until the transaction ends. */
  lock(id: number, transaction: ITransaction): Promise<ITradeProduct | null> {
    return this.reader.find(id, { transaction, lock: true });
  }

  findByCombination(combinationKey: string, transaction?: ITransaction): Promise<ITradeProduct | null> {
    return this.reader.findByCombination(combinationKey, { transaction });
  }

  findFirstOfModel(modelFamilyId: number, transaction: ITransaction): Promise<ITradeProduct | null> {
    return this.reader.findFirstOfModel(modelFamilyId, { transaction });
  }

  /** After `ConditionsFacade.lock`. The product stays hidden until its unit is published from its buyback or pawn. */
  async addVariant(variant: INewVariant, transaction: ITransaction): Promise<ITradeProduct> {
    const { modelFamilyId, base, itemType, conditionNodeIds, sellingPriceVnd, approvedByUserId } = variant;
    const family = await this.conditions.findFamily(modelFamilyId, transaction);
    if (family?.partnerId !== null)
      throw new InvalidRequestError('Choose a model of the shop.', { reason: 'MODEL_UNKNOWN' });
    const { name, brandName, modelCode, scale } = family;
    const combinationKey = this.conditions.combinationKey({
      partnerId: null,
      modelFamilyId,
      itemType,
      conditionNodeIds,
    });
    const skuSuffix = `-${itemType === 'new' ? 'N' : '2H'}-${combinationKey.slice(-10).toUpperCase()}`;
    const id = await this.adder.add(
      {
        sheet: {
          ...UNKNOWN_IDENTITY,
          name,
          brandName,
          modelCode,
          scale,
          ...family.identity,
          ...UNCHECKED_UNIT,
          sku: `${base.sku.slice(0, 170)}${skuSuffix}`,
          imageUrl: base.imageUrl,
          receivedAt: new Date(),
        },
        place: { modelFamilyId, itemType, conditionNodeIds, combinationKey },
        sellingPriceVnd,
        importPriceVnd: 0,
        isArchived: true,
        requiresIntake: true,
      },
      { userId: approvedByUserId, isAdmin: true },
      transaction,
    );
    const product = await this.find(id, transaction);
    if (!product) throw new Error(`Product ${id} was not added.`);
    return product;
  }

  /** Changes with everything a review before the sale looks at: photos, price, SKU and condition. */
  listingDigest(id: number, transaction?: ITransaction): Promise<string> {
    return this.reader.listingDigest(id, { transaction });
  }

  /** The unit passed the checks of its buyback or pawn. */
  putOnSale(id: number, transaction: ITransaction): Promise<void> {
    return this.change(
      id,
      (product) => {
        product.publishUnit();
      },
      transaction,
    );
  }

  /** Hides a product somebody else may own. */
  quarantine(id: number, transaction: ITransaction): Promise<void> {
    return this.change(
      id,
      (product) => {
        product.quarantine();
      },
      transaction,
    );
  }

  private async change(id: number, change: (product: Product) => void, transaction: ITransaction): Promise<void> {
    const [product] = await this.products.lock([id], transaction);
    if (!product) throw new InvalidRequestError('The product does not exist.', { reason: 'PRODUCT_NOT_FOUND' });
    change(product);
    await this.products.save(product, transaction);
  }
}
