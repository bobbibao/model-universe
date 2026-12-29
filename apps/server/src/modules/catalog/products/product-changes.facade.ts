import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError, InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import { type IProductRequest, ProductAdder } from './application/products/product.adder.js';
import { ProductEditor } from './application/products/product.editor.js';
import { type IProductRepository, PRODUCT_REPOSITORY } from './application/products/product.repository.interface.js';
import { contentChanges, contentVersionOf, type IProductContent } from './domain/products/product-content.js';
import type { IProductSheet } from './domain/products/product-sheet.js';
import { type IProductProps, pricesFor, type Product } from './domain/products/product.entity.js';

/**
 * What nobody but an admin decides, on the admin site: the supplier, the box a parcel is quoted by, whether the start
 * page shows it, and above all whether customers are paid by its price. A buyback also asks products nobody sees yet.
 */
const LEFT_TO_ADMINS = {
  ...{ supplierId: null, weight: null, dimensions: null, packaging: null },
  ...{ inventoryStatus: 'available', isServiceReference: false, isFeatured: false },
} as const satisfies Partial<IProductSheet>;

/** Of the shop itself, without a cost: the cost comes with the goods. */
export interface INewDraft extends Pick<IProductRequest, 'place' | 'sellingPriceVnd'> {
  readonly sheet: Omit<IProductSheet, keyof typeof LEFT_TO_ADMINS>;
}

export interface IContentChange {
  readonly before: Partial<IProductContent>;
  readonly after: Partial<IProductContent>;
  /** Of what the product says now. */
  readonly contentVersion: string;
}

interface IPricesBefore {
  /** S; an older product has none. */
  readonly sellingPriceVnd: number | null;
  readonly listPriceVnd: number;
  readonly buybackPriceVnd: number | null;
}
export interface IPriceChange {
  readonly before: IPricesBefore;
  readonly after: ReturnType<typeof pricesFor>;
}

const pricesOf = ({ sellingPriceVnd, listPriceVnd, buybackPriceVnd }: IProductProps): IPricesBefore => ({
  ...{ sellingPriceVnd, listPriceVnd, buybackPriceVnd },
});

/**
 * Changes for a module that records them itself, by the same rules as those of the admin site and always inside the
 * caller's transaction. Each one changes what it names and nothing else.
 */
@Injectable()
export class ProductChangesFacade {
  constructor(
    @Inject(PRODUCT_REPOSITORY) private readonly products: IProductRepository,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    private readonly adder: ProductAdder,
    private readonly editor: ProductEditor,
  ) {}

  /** Hidden, and it waits for an admin like a product of the staff, whoever asks for it. */
  async addDraft(
    draft: INewDraft,
    userId: number,
    transaction: ITransaction,
  ): Promise<IContentChange & { readonly productId: number; readonly prices: IPricesBefore }> {
    const sheet = { ...draft.sheet, ...LEFT_TO_ADMINS };
    const request = { ...draft, sheet, importPriceVnd: 0, isArchived: true };
    const productId = await this.adder.addAt(request, { userId, isAdmin: false }, transaction);
    const { props } = await this.lock(productId, transaction);
    const { after } = contentChanges({} as IProductContent, props);
    return { productId, before: {}, after, contentVersion: contentVersionOf(props), prices: pricesOf(props) };
  }

  /** Takes a draft out of the list of those that wait. It stays hidden: products are never deleted. */
  async withdrawDraft(
    productId: number,
    expectedContentVersion: string,
    userId: number,
    transaction: ITransaction,
  ): Promise<void> {
    const product = await this.lock(productId, transaction);
    if (contentVersionOf(product.props) !== expectedContentVersion)
      throw new ConflictError('The draft changed since.', { reason: 'PRODUCT_CHANGED' });
    product.withdrawDraft();
    await this.products.save(product, transaction);
    await this.auditLog.record(
      {
        ...{ actorUserId: userId, action: 'products.withdrawDraft', entityType: 'product', entityId: productId },
        details: { sku: product.props.sku },
      },
      transaction,
    );
  }

  /** What the product says; not its price, its stock or whether customers see it. On sale it shows at once. */
  async editContent(
    productId: number,
    content: Partial<IProductContent>,
    expectedContentVersion: string,
    userId: number,
    transaction: ITransaction,
  ): Promise<IContentChange> {
    const { itemType, conditionNodeIds, ...sheet } = content;
    const { before, after } = await this.editor.edit(
      productId,
      { sheet, place: { itemType, conditionNodeIds }, expectedContentVersion, isListingKept: true },
      { userId, isAdmin: true },
      transaction,
    );
    return { ...contentChanges(before, after), contentVersion: contentVersionOf(after) };
  }

  /** What a new selling price would change; it changes nothing. */
  async checkPrice(productId: number, sellingPriceVnd: number): Promise<IPriceChange> {
    const product = await this.products.find(productId);
    if (!product) throw new NotFoundError('The product was not found.');
    product.assertOfShop();
    product.assertSorted();
    const before = pricesOf(product.props);
    if (before.sellingPriceVnd === sellingPriceVnd)
      throw new InvalidRequestError('This is the price already.', { reason: 'PRICE_UNCHANGED' });
    return { before, after: pricesFor(sellingPriceVnd) };
  }

  /** `userId`: of the admin who decides. `expected`: the prices they decided about. */
  async changePrice(
    productId: number,
    { sellingPriceVnd, expected }: { readonly sellingPriceVnd: number; readonly expected: IPriceChange['before'] },
    userId: number,
    transaction: ITransaction,
  ): Promise<void> {
    const { before } = await this.editor.edit(
      productId,
      {
        ...{ sheet: {}, place: {}, sellingPriceVnd, isListingKept: true },
        expectedListPriceVnd: expected.listPriceVnd,
      },
      { userId, isAdmin: true },
      transaction,
    );
    if (before.sellingPriceVnd !== expected.sellingPriceVnd)
      throw new ConflictError('The price changed since.', { reason: 'PRICE_CHANGED' });
  }

  private async lock(productId: number, transaction: ITransaction): Promise<Product> {
    const [product] = await this.products.lock([productId], transaction);
    if (!product) throw new NotFoundError('The product was not found.');
    return product;
  }
}
