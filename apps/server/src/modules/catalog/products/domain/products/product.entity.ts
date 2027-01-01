import { buybackPriceVnd, listPriceVnd } from '@mu/domain';
import { ConflictError, ForbiddenError, InvalidRequestError } from '#common/domain/errors.js';
import type { ItemType } from './item-type.policy.js';
import { contentVersionOf } from './product-content.js';
import {
  boxTexts,
  type ICatalogPlace,
  type IModelIdentity,
  identityOf,
  type InventoryStatus,
  type IProductSheet,
} from './product-sheet.js';

/** Staff prepare products; an admin decides what goes on sale. */
export interface IEditor {
  readonly userId: number;
  readonly isAdmin: boolean;
}

interface IPrices {
  /** S, the only price anybody enters; `null` for products from before S existed. */
  readonly sellingPriceVnd: number | null;
  /** R, the price on the web. */
  readonly listPriceVnd: number;
  /** B, what the shop pays a customer for one. */
  readonly buybackPriceVnd: number | null;
  readonly sellingPriceApprovedAt: Date | null;
  readonly sellingPriceApprovedByUserId: number | null;
}

export interface IProductProps extends IProductSheet, IPrices {
  readonly id: number;
  /** The seller; `null` for the shop's own goods. */
  readonly partnerId: number | null;
  readonly modelFamilyId: number | null;
  readonly itemType: ItemType;
  readonly conditionNodeIds: readonly number[];
  readonly combinationKey: string | null;
  /** An older product nobody has sorted into the catalog yet. */
  readonly needsReview: boolean;
  /** The cost of the latest receipt. */
  readonly importPriceVnd: number;
  /** Only the stock ledger changes it. */
  readonly stock: number;
  /** `review`: staff prepared it and an admin has to publish it. */
  readonly listingStatus: string;
  readonly isArchived: boolean;
  /** A unit of a customer: it is published from its buyback or pawn, after the check there. */
  readonly requiresIntake: boolean;
  /** It became one with another product, which is sold in its place. */
  readonly isMerged: boolean;
  readonly salesChannel: string;
  readonly ownershipVerifiedAt: Date | null;
  readonly ownershipReference: string | null;
  readonly updatedAt: Date;
}

export interface INewProduct {
  readonly id: number;
  readonly sheet: IProductSheet;
  readonly place: ICatalogPlace;
  readonly sellingPriceVnd: number;
  readonly importPriceVnd: number;
  readonly isArchived: boolean;
  /** A unit of a customer, which its buyback or pawn publishes. */
  readonly requiresIntake?: boolean;
  readonly salesChannel?: string;
}

/** What is left out stays as it is. */
export interface IProductChanges {
  readonly sheet: Partial<IProductSheet>;
  readonly sellingPriceVnd?: number | undefined;
  /** The list price the editor saw; needed when the price changes. */
  readonly expectedListPriceVnd?: number | undefined;
  readonly isArchived?: boolean | undefined;
  /** Of the product the editor saw; a product with other content is refused. */
  readonly expectedContentVersion?: string | undefined;
  /** Changes what is named and nothing else: no other save publishes the product or approves its price by the way. */
  readonly isListingKept?: boolean;
}

/** What is left out stays as it is. */
export interface IBulkEdit {
  readonly place?: ICatalogPlace | undefined;
  readonly isFeatured?: boolean | undefined;
  readonly isArchived?: boolean | undefined;
  readonly inventoryStatus?: InventoryStatus | undefined;
  readonly isServiceReference?: boolean | undefined;
}

/** What the product itself does not know. */
export interface IProductFacts {
  /** The main picture was uploaded to the shop and is not one from elsewhere. */
  readonly isPictureUploaded: boolean;
  /** Records such as orders point to it. */
  readonly hasHistory: boolean;
}

const MAX_SELLING_PRICE_VND = 1_000_000_000;

/** The prices that follow from S. */
export const pricesFor = (sellingPriceVnd: number) => {
  if (!Number.isSafeInteger(sellingPriceVnd) || sellingPriceVnd < 1 || sellingPriceVnd > MAX_SELLING_PRICE_VND)
    throw new InvalidRequestError('The selling price S must be between 1 and 1,000,000,000 VND.');
  return {
    sellingPriceVnd,
    listPriceVnd: listPriceVnd(sellingPriceVnd),
    buybackPriceVnd: buybackPriceVnd(sellingPriceVnd),
  };
};

const pricesOf = (sellingPriceVnd: number, { userId, isAdmin }: IEditor): IPrices => ({
  ...pricesFor(sellingPriceVnd),
  sellingPriceApprovedAt: new Date(),
  sellingPriceApprovedByUserId: isAdmin ? userId : null,
});

/** The rules that connect fields of a sheet. */
const consistent = <TSheet extends IProductSheet>(sheet: TSheet, itemType: ItemType): TSheet => ({
  ...sheet,
  ...(sheet.packaging && boxTexts(sheet.packaging)),
  ...(itemType === 'new' && { conditionPercent: null }),
  ...(sheet.modelKind === 'metal_build' && sheet.assemblyState === 'unassembled' && { assemblyState: 'assembled' }),
});

const isPublished = ({ isArchived, listingStatus }: IProductProps): boolean =>
  !isArchived && listingStatus === 'published';

const assertPictured = (itemType: ItemType, { isPictureUploaded }: Pick<IProductFacts, 'isPictureUploaded'>): void => {
  if (itemType === 'preowned' && !isPictureUploaded)
    throw new InvalidRequestError('A second-hand product needs a real photo before it goes on sale.', {
      reason: 'REAL_PHOTO_REQUIRED',
    });
};

/** A product of the shop. What a partner sells is a listing of `partners/marketplace`. */
export class Product {
  private constructor(private current: IProductProps) {}

  /** Without stock: goods come in through `inventory`. */
  static add(
    { sheet, place, sellingPriceVnd, requiresIntake = false, salesChannel = 'web', ...rest }: INewProduct,
    editor: IEditor,
    facts: Pick<IProductFacts, 'isPictureUploaded'>,
  ): Product {
    const isHidden = rest.isArchived || !editor.isAdmin;
    if (!isHidden) assertPictured(place.itemType, facts);
    return new Product({
      ...consistent(sheet, place.itemType),
      ...place,
      ...pricesOf(sellingPriceVnd, editor),
      id: rest.id,
      partnerId: null,
      needsReview: false,
      importPriceVnd: rest.importPriceVnd,
      stock: 0,
      listingStatus: editor.isAdmin ? (isHidden ? 'draft' : 'published') : 'review',
      isArchived: isHidden,
      requiresIntake,
      isMerged: false,
      salesChannel,
      ownershipVerifiedAt: null,
      ownershipReference: null,
      updatedAt: new Date(),
    });
  }

  /** For repositories only. */
  static restore(props: IProductProps): Product {
    return new Product(props);
  }

  get props(): IProductProps {
    return this.current;
  }

  get identity(): IModelIdentity {
    return identityOf(this.current);
  }

  assertOfShop(): void {
    if (this.current.partnerId !== null)
      throw new ConflictError('A partner manages this product as a listing.', { reason: 'PARTNER_LISTING_REQUIRED' });
  }

  /** An older product gets its place in the catalog with the next save on the admin site, by a person. */
  assertSorted(): void {
    if (this.current.needsReview)
      throw new ConflictError('Give this older product its place in the catalog on the admin site first.', {
        reason: 'PRODUCT_UNSORTED',
      });
  }

  edit(
    { sheet, sellingPriceVnd, expectedListPriceVnd, isArchived, ...conditions }: IProductChanges,
    place: ICatalogPlace,
    editor: IEditor,
    facts: IProductFacts,
  ): void {
    const { expectedContentVersion, isListingKept = false } = conditions;
    this.assertOfShop();
    if (expectedContentVersion !== undefined && expectedContentVersion !== contentVersionOf(this.current))
      throw new ConflictError('The product changed. Read it again before you change it.', {
        reason: 'PRODUCT_CHANGED',
      });
    if (isListingKept) this.assertSorted();
    if (!editor.isAdmin) this.assertDraft(isArchived);
    const isHidden = !editor.isAdmin || (isArchived ?? this.current.isArchived);
    if (!isHidden) this.assertMayBeSold();
    this.assertMayMove(place, facts);
    if (!isHidden) assertPictured(place.itemType, facts);

    const isMetalBuildBefore = this.current.modelKind === 'metal_build';
    const isKitNow = isMetalBuildBefore && sheet.modelKind !== undefined && sheet.modelKind !== 'metal_build';
    this.change({
      ...consistent({ ...this.current, ...(isKitNow && { assemblyState: 'unassembled' }), ...sheet }, place.itemType),
      ...place,
      needsReview: false,
      isArchived: isHidden,
      ...(!isListingKept && { listingStatus: this.statusAfter(isHidden, editor) }),
    });
    if (isListingKept && sellingPriceVnd === undefined) return;
    this.price(sellingPriceVnd, expectedListPriceVnd, editor);
  }

  /** One change to many products, the same for each. Taking a product off sale is always possible for the shop's own. */
  editInBulk(edit: IBulkEdit, expectedUpdatedAt: Date, facts: IProductFacts): void {
    this.assertOfShop();
    const { place, isFeatured, isArchived, inventoryStatus, isServiceReference } = edit;
    const { current } = this;
    if (+current.updatedAt !== +expectedUpdatedAt)
      throw new ConflictError('Somebody changed the product since it was shown.', { reason: 'PRODUCT_CHANGED' });
    const others = [place, isFeatured, inventoryStatus, isServiceReference];
    const isOnlyArchived = isArchived === true && others.every((change) => change === undefined);
    if (current.needsReview && !isOnlyArchived)
      throw new ConflictError('Check the type and conditions of the product first.', {
        reason: 'CATALOG_REVIEW_REQUIRED',
      });
    if (place) this.assertMayMove(place, facts);

    const isPublishing = isArchived === false && !isPublished(current);
    if (isPublishing) this.assertMayBeSold();
    const next: IProductProps = {
      ...current,
      ...place,
      ...(inventoryStatus !== undefined && { inventoryStatus }),
      ...(isServiceReference !== undefined && { isServiceReference }),
      ...(isFeatured !== undefined && { isFeatured }),
      ...(isArchived !== undefined && { isArchived }),
      ...(isArchived && { isFeatured: false }),
      ...(isPublishing && { listingStatus: 'published' }),
    };
    if (isPublishing || (place && !next.isArchived)) assertPictured(next.itemType, facts);
    if (isFeatured && !(isPublished(next) && next.inventoryStatus === 'available'))
      throw new ConflictError('Only a product on sale can be featured.', { reason: 'NOT_ON_SALE' });
    this.current = next;
  }

  /** Gives an older product its place, so that another condition of the model can be added. */
  sortInto(place: ICatalogPlace): void {
    this.assertOfShop();
    this.change({ ...place, needsReview: false });
  }

  /** Whoever prepared it does not want it any more. It stays hidden, and nobody is asked to publish it. */
  withdrawDraft(): void {
    this.assertOfShop();
    if (!this.current.isArchived || this.current.listingStatus !== 'review')
      throw new ConflictError('The product is no draft any more.', { reason: 'PRODUCT_CHANGED' });
    this.change({ listingStatus: 'draft' });
  }

  /** Products are never deleted: orders and old addresses point to them. */
  archive(): void {
    this.assertOfShop();
    this.change({ isArchived: true, isFeatured: false });
  }

  /** After the checks of the buyback or pawn the unit came from. */
  publishUnit(): void {
    this.assertOfShop();
    this.change({ isArchived: false, listingStatus: 'published', requiresIntake: false });
  }

  /** Somebody else may own it. */
  quarantine(): void {
    this.change({ inventoryStatus: 'quarantine', listingStatus: 'hidden' });
  }

  verifyOwnership(reference: string): void {
    this.change({ ownershipVerifiedAt: new Date(), ownershipReference: reference });
  }

  private change(changes: Partial<IProductProps>): void {
    this.current = { ...this.current, ...changes };
  }

  private price(sellingPriceVnd: number | undefined, expectedListPriceVnd: number | undefined, editor: IEditor): void {
    const { current } = this;
    const entered = sellingPriceVnd ?? current.sellingPriceVnd;
    // A product from before S existed keeps its price until somebody enters one.
    if (entered === null) return;
    const isApproved = entered === current.sellingPriceVnd && current.sellingPriceApprovedAt !== null;
    const prices = pricesOf(entered, editor);
    if (prices.listPriceVnd !== current.listPriceVnd && expectedListPriceVnd !== current.listPriceVnd)
      throw new ConflictError('The price changed. Reload before saving a new one.', { reason: 'PRICE_CHANGED' });
    this.change({
      ...prices,
      ...(isApproved && {
        sellingPriceApprovedAt: current.sellingPriceApprovedAt,
        sellingPriceApprovedByUserId: current.sellingPriceApprovedByUserId,
      }),
    });
  }

  private statusAfter(isHidden: boolean, { isAdmin }: IEditor): string {
    if (!isAdmin) return 'review';
    return isHidden ? this.current.listingStatus : 'published';
  }

  private assertMayBeSold(): void {
    if (this.current.isMerged)
      throw new ConflictError('The product was merged into another one.', { reason: 'PRODUCT_MERGED' });
    if (this.current.requiresIntake)
      throw new ConflictError('Publish this unit from its buyback or pawn.', { reason: 'SOURCE_PUBLICATION_REQUIRED' });
  }

  private assertDraft(isArchived: boolean | undefined): void {
    if (!this.current.isArchived && this.current.listingStatus === 'published')
      throw new ForbiddenError('The product is on sale: ask an admin to change it.');
    if (isArchived === false) throw new ForbiddenError('An admin publishes this product.');
  }

  /** Records of the past must keep saying what was sold. */
  private assertMayMove(place: ICatalogPlace, facts: IProductFacts): void {
    if (this.isMove(place) && this.isUsed(facts))
      throw new ConflictError('The product has stock or history. Add the other combination as a product of its own.', {
        reason: 'SKU_IDENTITY_LOCKED',
      });
  }

  private isMove({ combinationKey }: ICatalogPlace): boolean {
    return this.current.combinationKey !== null && this.current.combinationKey !== combinationKey;
  }

  private isUsed({ hasHistory }: IProductFacts): boolean {
    return this.current.stock > 0 || hasHistory;
  }
}
