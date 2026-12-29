import { describe, expect, it } from 'vitest';
import { contentVersionOf } from '#modules/catalog/products/domain/products/product-content.js';
import { type IProductProps, Product } from '#modules/catalog/products/domain/products/product.entity.js';
import type { ICatalogPlace, IProductSheet } from '#modules/catalog/products/domain/products/product-sheet.js';

const ADMIN = { userId: 9, isAdmin: true };
const STAFF = { userId: 8, isAdmin: false };
const NEW: ICatalogPlace = { modelFamilyId: 1, itemType: 'new', conditionNodeIds: [], combinationKey: 'shop:1:new' };
const USED: ICatalogPlace = { ...NEW, itemType: 'preowned', combinationKey: 'shop:1:preowned' };
const FACTS = { isPictureUploaded: true, hasHistory: false };

const sheet: IProductSheet = {
  sku: 'RX-1',
  name: 'RX-78-2',
  brandName: 'Bandai',
  modelCode: null,
  scale: '1/144',
  description: null,
  descriptionEn: null,
  descriptionVi: null,
  categoryId: null,
  supplierId: null,
  weight: null,
  dimensions: null,
  packaging: null,
  assemblyState: 'unassembled',
  boxCondition: null,
  conditionNote: null,
  conditionPercent: 80,
  includedAccessories: [],
  missingAccessories: [],
  defects: [],
  imageUrl: '/uploads/1.webp',
  images: [],
  receivedAt: new Date(),
  inventoryStatus: 'available',
  isServiceReference: true,
  isFeatured: false,
};
const add = (editor = ADMIN, { place = NEW, isArchived = false, isPictureUploaded = true, changes = {} } = {}) =>
  Product.add(
    { id: 1, sheet: { ...sheet, ...changes }, place, sellingPriceVnd: 900_000, importPriceVnd: 500_000, isArchived },
    editor,
    { isPictureUploaded },
  );
const having = (changes: Partial<IProductProps>) => Product.restore({ ...add().props, ...changes });

describe('a new product', () => {
  it('has every price from S and no stock', () => {
    expect(add().props).toMatchObject({
      sellingPriceVnd: 900_000,
      listPriceVnd: 1_000_000,
      buybackPriceVnd: 720_000,
      sellingPriceApprovedByUserId: 9,
      stock: 0,
      listingStatus: 'published',
      isArchived: false,
      conditionPercent: null,
    });
  });

  it.each([0, 1.5, 1_000_000_001])('is refused with a selling price of %s', (sellingPriceVnd) => {
    const request = { id: 1, sheet, place: NEW, sellingPriceVnd, importPriceVnd: 0, isArchived: true };
    expect(() => Product.add(request, ADMIN, { isPictureUploaded: true })).toThrow('between 1 and 1,000,000,000');
  });

  it('of staff waits for an admin', () => {
    expect(add(STAFF).props).toMatchObject({ isArchived: true, listingStatus: 'review' });
  });

  it('is hidden as a draft when the admin says so', () => {
    expect(add(ADMIN, { isArchived: true }).props).toMatchObject({ isArchived: true, listingStatus: 'draft' });
  });

  it('that is second-hand needs a real photo, but only to go on sale', () => {
    const wrong = { place: USED, isPictureUploaded: false };
    expect(() => add(ADMIN, wrong)).toThrow('real photo');
    expect(add(ADMIN, { ...wrong, isArchived: true }).props).toMatchObject({ conditionPercent: 80 });
    expect(add(STAFF, wrong).props.isArchived).toBe(true);
  });

  it('describes its box by the measured size', () => {
    const packaging = { lengthCm: 30, widthCm: 20, heightCm: 10, weightGram: 1250, fragile: true, orientation: 'flat' };
    expect(add(ADMIN, { changes: { packaging, weight: 'heavy' } }).props).toMatchObject({
      weight: '1.25 kg (cả hộp)',
      dimensions: '30 × 20 × 10 cm (hộp)',
    });
  });
});

describe('editing', () => {
  it('changes only what was named, and keeps the approval of the same S', () => {
    const approvedAt = new Date('2026-01-01');
    const product = having({ sellingPriceApprovedAt: approvedAt, sellingPriceApprovedByUserId: 3 });
    product.edit({ sheet: { name: 'Zaku' }, sellingPriceVnd: 900_000 }, NEW, ADMIN, FACTS);
    expect(product.props).toMatchObject({
      name: 'Zaku',
      brandName: 'Bandai',
      sellingPriceApprovedAt: approvedAt,
      sellingPriceApprovedByUserId: 3,
      listingStatus: 'published',
    });
  });

  it('takes a new price only from who saw the current one', () => {
    const product = having({});
    const change = { sheet: {}, sellingPriceVnd: 1_800_000 };
    expect(() => {
      product.edit(change, NEW, ADMIN, FACTS);
    }).toThrow('price changed');
    product.edit({ ...change, expectedListPriceVnd: 1_000_000 }, NEW, ADMIN, FACTS);
    expect(product.props).toMatchObject({ listPriceVnd: 2_000_000, buybackPriceVnd: 1_494_000 });
  });

  it('minds what was read of it only when the caller names it', () => {
    const product = having({});
    const read = contentVersionOf(product.props);
    product.edit({ sheet: { name: 'Zaku' } }, NEW, ADMIN, FACTS);
    const change = { sheet: { scale: '1/100' } };
    expect(() => {
      product.edit({ ...change, expectedContentVersion: read }, NEW, ADMIN, FACTS);
    }).toThrow('Read it again');
    expect(product.props.scale).toBe(sheet.scale);
    product.edit({ ...change, expectedContentVersion: contentVersionOf(product.props) }, NEW, ADMIN, FACTS);
    // The form of the admin site names none, and saves as it always did.
    product.edit({ sheet: { name: 'Gouf' } }, NEW, ADMIN, FACTS);
    expect(product.props).toMatchObject({ name: 'Gouf', scale: '1/100' });
  });

  it('is the same to who read it after a sale and a new price', () => {
    const product = having({});
    const sold = having({ stock: 4, listPriceVnd: 2_000_000 });
    expect(contentVersionOf(sold.props)).toBe(contentVersionOf(product.props));
  });

  it('keeps the price of a product from before S existed', () => {
    const old = having({ sellingPriceVnd: null, listPriceVnd: 777_000, buybackPriceVnd: null });
    old.edit({ sheet: {} }, NEW, ADMIN, FACTS);
    expect(old.props).toMatchObject({ sellingPriceVnd: null, listPriceVnd: 777_000 });
  });

  it.each([
    ['stock', { stock: 1 }, false],
    ['history', {}, true],
  ])('never makes something else of a product with %s', (_, props, hasHistory) => {
    const product = having(props);
    expect(() => {
      product.edit({ sheet: {} }, USED, ADMIN, { ...FACTS, hasHistory });
    }).toThrow('stock or history');
    product.edit({ sheet: { name: 'Zaku' } }, NEW, ADMIN, { ...FACTS, hasHistory });
    expect(product.props.name).toBe('Zaku');
  });

  it('by staff ends in review, and never touches what is on sale', () => {
    expect(() => {
      having({}).edit({ sheet: {} }, NEW, STAFF, FACTS);
    }).toThrow('on sale');
    const draft = having({ isArchived: true, listingStatus: 'draft' });
    expect(() => {
      draft.edit({ sheet: {}, isArchived: false }, NEW, STAFF, FACTS);
    }).toThrow('publishes');
    draft.edit({ sheet: {} }, NEW, STAFF, FACTS);
    expect(draft.props).toMatchObject({ isArchived: true, listingStatus: 'review' });
    draft.edit({ sheet: {}, isArchived: false }, NEW, ADMIN, FACTS);
    expect(draft.props).toMatchObject({ isArchived: false, listingStatus: 'published' });
  });

  it('does not publish a unit of a customer, nor a second-hand one without a photo', () => {
    const publish = (props: Partial<IProductProps>, place: ICatalogPlace, isPictureUploaded = true) => {
      having({ isArchived: true, ...props }).edit({ sheet: {}, isArchived: false }, place, ADMIN, {
        ...FACTS,
        isPictureUploaded,
      });
    };
    expect(() => {
      publish({ requiresIntake: true }, NEW);
    }).toThrow('buyback or pawn');
    expect(() => {
      publish({}, USED, false);
    }).toThrow('real photo');
  });

  it('is not for a listing of a partner', () => {
    expect(() => {
      having({ partnerId: 7 }).edit({ sheet: {} }, NEW, ADMIN, FACTS);
    }).toThrow('partner');
  });
});
