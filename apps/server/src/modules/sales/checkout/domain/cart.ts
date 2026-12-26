export const MAX_CART_LINES = 100;
export const MAX_LINE_QUANTITY = 999;

export interface ICartItem {
  readonly productId: number;
  readonly quantity: number;
}

type CartLineStatus = 'OK' | 'UNAVAILABLE' | 'OUT_OF_STOCK' | 'INSUFFICIENT_STOCK';

export interface ICartLine extends ICartItem {
  readonly status: CartLineStatus;
  /** 0 for what is no longer sold. */
  readonly availableStock: number;
  /** 0 unless the line can be bought. */
  readonly lineTotalVnd: number;
}

interface ICartProduct {
  readonly isSellable: boolean;
  readonly stock: number;
  readonly salePriceVnd: number;
}

/** One line for each product, in the order the customer added them. */
export const mergeCartItems = (items: readonly ICartItem[]): ICartItem[] => {
  const quantities = new Map<number, number>();
  for (const { productId, quantity } of items)
    quantities.set(productId, Math.min(MAX_LINE_QUANTITY, (quantities.get(productId) ?? 0) + quantity));
  return [...quantities].map(([productId, quantity]) => ({ productId, quantity }));
};

const statusOf = (quantity: number, product: ICartProduct | null): CartLineStatus => {
  if (!product?.isSellable) return 'UNAVAILABLE';
  if (product.stock <= 0) return 'OUT_OF_STOCK';
  return quantity > product.stock ? 'INSUFFICIENT_STOCK' : 'OK';
};

/** Price and stock always come from the database, never from the client. `null` is a product that does not exist. */
export const cartLine = ({ productId, quantity }: ICartItem, product: ICartProduct | null): ICartLine => {
  const status = statusOf(quantity, product);
  return {
    productId,
    quantity,
    status,
    availableStock: product && status !== 'UNAVAILABLE' ? Math.max(0, product.stock) : 0,
    lineTotalVnd: product && status === 'OK' ? product.salePriceVnd * quantity : 0,
  };
};

export const subtotalVnd = (lines: readonly ICartLine[]): number =>
  lines.reduce((sum, { lineTotalVnd }) => sum + lineTotalVnd, 0);
