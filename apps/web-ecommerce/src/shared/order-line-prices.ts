import { memberPrice } from './pricing';

// What each line of a placed order shows, the way the shop shows prices (owner request 2026-12-13): the price the
// customer actually paid for the item first, the higher list price struck next to it.
//  - A shop item bought with the member code: member price S (R less the member percent), R struck.
//  - A sale item: its sale price, the list price struck.
//  - Anything else: its price, nothing struck.
// The order's money is unchanged: the member discount is moved from the "discount" line into the item prices, so the
// subtotal of the shown prices, the remaining discount, shipping and the total still add up to `order.total`.

export interface OrderLineInput {
  productId: number;
  quantity: number;
  unitPrice: number;
  modelSnapshot?: Record<string, unknown> | null;
}

export interface OrderBenefitInput {
  voucher?: { source?: unknown; discountPercent?: unknown } | null;
  eligibleProductIds?: unknown;
}

export interface OrderMoneyInput {
  total: number;
  discount?: number | null;
  shippingFee?: number | null;
  shippingDiscountVnd?: number | null;
}

export interface ShownOrderLine {
  unitVnd: number;
  lineVnd: number;
  // The struck unit price, or null when the line is at its list price.
  listUnitVnd: number | null;
}

export interface ShownOrderPrices {
  lines: ShownOrderLine[];
  // The sum of the shown line prices.
  subtotalVnd: number;
  // The discounts not already in the line prices (rank benefit, other vouchers), never negative.
  discountVnd: number;
  // What the struck prices and the discounts saved together.
  savedVnd: number;
  // The member code's discount is shown inside the line prices (so it is not listed again as a voucher).
  memberInPrices: boolean;
}

const whole = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : 0);

export function shownOrderPrices(
  items: OrderLineInput[],
  order: OrderMoneyInput,
  benefit?: OrderBenefitInput | null,
): ShownOrderPrices {
  const memberPercent = benefit?.voucher?.source === 'member' ? whole(benefit.voucher.discountPercent) : 0;
  const eligible = new Set(Array.isArray(benefit?.eligibleProductIds) ? (benefit.eligibleProductIds as number[]) : []);
  const lines = items.map((item) => {
    const paid = whole(item.unitPrice);
    const unitVnd = memberPercent > 0 && eligible.has(item.productId) ? memberPrice(paid, memberPercent) : paid;
    const listVnd = Math.max(paid, whole(item.modelSnapshot?.financeListUnitVnd));
    return {
      unitVnd,
      lineVnd: unitVnd * item.quantity,
      listUnitVnd: listVnd > unitVnd ? listVnd : null,
    };
  });
  const subtotalVnd = lines.reduce((sum, line) => sum + line.lineVnd, 0);
  const listSubtotal = lines.reduce(
    (sum, line, index) => sum + (line.listUnitVnd ?? line.unitVnd) * items[index].quantity,
    0,
  );
  // The goods after every discount: the total without the shipping the customer paid.
  const goodsVnd = whole(order.total) - whole(order.shippingFee) + whole(order.shippingDiscountVnd);
  const discountVnd = Math.max(0, subtotalVnd - goodsVnd);
  const memberInPrices = memberPercent > 0 && items.some((item) => eligible.has(item.productId));
  return { lines, subtotalVnd, discountVnd, savedVnd: Math.max(0, listSubtotal - goodsVnd), memberInPrices };
}
