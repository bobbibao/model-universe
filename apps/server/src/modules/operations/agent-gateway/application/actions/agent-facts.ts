import type { IProductCard, IProductPageView } from '../../../../catalog/products/index.js';
import type { ICartView } from '../../../../sales/checkout/index.js';
import type { IOwnOrderView } from '../../../../sales/orders/index.js';
import type { IReturnOptionsView } from '../../../../sales/returns/index.js';
import type { AssistantLocale } from '../assistant/assistant-texts.js';

/*
 * The shop in the words of the agent (`apps/agent-service`, domain/customer/slots.py): amounts are whole VND, without the
 * unit in the name. Only what an answer needs: no address, phone number, seller or cost.
 */

export type KnownProduct = IProductCard | IProductPageView;

const MAX_DESCRIPTION = 400;

export const productFacts = (product: KnownProduct, locale: AssistantLocale) => ({
  id: product.id,
  name: product.name,
  brand: product.brandName,
  scale: product.scale,
  modelCode: product.modelCode,
  category: product.category?.name,
  condition: product.itemType,
  conditionLabels: product.conditionLabels,
  assemblyState: product.assemblyState,
  salePrice: product.salePriceVnd,
  listPrice: product.listPriceVnd,
  stock: product.stock,
  rating: product.rating,
  reviewCount: product.reviewCount,
  ...('products' in product && {
    // To buy the model in another condition, the customer adds that unit.
    conditionOptions: product.products.map((unit) => ({
      productId: unit.id,
      condition: unit.itemType,
      conditionLabels: unit.conditionLabels,
      note: unit.conditionNote,
      missingAccessories: unit.missingAccessories,
      defects: unit.defects,
      salePrice: unit.salePriceVnd,
      stock: unit.stock,
    })),
    boxCondition: product.boxCondition,
    includedAccessories: product.includedAccessories,
    defects: product.defects,
    description: ((locale === 'en' ? product.descriptionEn : product.descriptionVi) ?? product.description)?.slice(
      0,
      MAX_DESCRIPTION,
    ),
    weight: product.weight,
    dimensions: product.dimensions,
  }),
});

/** A model reads SHIPPED as "it has arrived". */
const STATUS_MEANS: Readonly<Record<IOwnOrderView['status'], string>> = {
  PROCESSING: 'the shop prepares it; not sent yet',
  SHIPPED: 'on its way with the carrier; not received yet',
  DELIVERED: 'received by the customer',
  CANCELLED: 'cancelled',
};

export const orderFacts = ({ id, status, totalVnd, createdAt, items }: IOwnOrderView) => ({
  id,
  status,
  statusMeans: STATUS_MEANS[status],
  total: totalVnd,
  createdAt,
  items: items.map(({ productId, productName, quantity, unitPriceVnd }) => ({
    productId,
    productName,
    quantity,
    unitPrice: unitPriceVnd,
  })),
});

export const cartFacts = (cart: ICartView) => ({
  lines: cart.lines.map(({ productId, quantity, status, availableStock, lineTotalVnd, product }) => ({
    productId,
    quantity,
    status,
    availableStock,
    lineTotal: lineTotalVnd,
    product: product && { id: product.id, name: product.name, salePrice: product.salePriceVnd },
  })),
  subtotal: cart.subtotalVnd,
  discount: cart.discountVnd,
  total: cart.totalVnd,
  itemCount: cart.itemCount,
  hasIssues: cart.hasIssues,
  earnedPoints: cart.earnedPoints,
});

/** Each line has the name of its product, so the words of the customer lead to a line of the order. */
export const returnFacts = ({ refusal, deadline, lines, returns }: IReturnOptionsView, order: IOwnOrderView) => {
  const bought = new Map(order.items.map((item) => [item.id, item]));
  return {
    canRequest: refusal === null,
    blockedReason: refusal,
    deadline,
    lines: lines.map((line) => {
      const item = bought.get(line.orderItemId);
      return { ...line, productId: item?.productId, productName: item?.productName };
    }),
    returns: returns.map(({ id, code, stage, status, resolutionStatus, customerNote, adminNote, createdAt }) => ({
      ...{ id, code, stage, status, resolutionStatus, customerNote, adminNote, createdAt },
    })),
  };
};

/** What lists show; the page of a product has much more. */
export const cardOf = (product: KnownProduct): IProductCard => {
  if (!('products' in product)) return product;
  return product.products.find(({ id }) => id === product.id) ?? product;
};

const MAX_TEXT = 1500;
const MAX_ITEMS = 8;

/** What goes to the agent as JSON, without endless texts and lists. */
export const compact = (value: unknown): unknown => {
  if (typeof value === 'string') return value.slice(0, MAX_TEXT);
  if (Array.isArray(value)) return value.slice(0, MAX_ITEMS).map(compact);
  if (value instanceof Date) return value.toISOString();
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, compact(item)]));
};
