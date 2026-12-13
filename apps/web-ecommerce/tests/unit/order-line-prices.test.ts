import { shownOrderPrices } from '../../src/shared/order-line-prices';

const snapshot = (listVnd: number) => ({ financeListUnitVnd: listVnd });

describe('shownOrderPrices', () => {
  it('shows member prices with the list price struck and keeps the order total', () => {
    // MU960-like: shop items with the member code and a 15,000 rank benefit.
    const items = [
      { productId: 1, quantity: 1, unitPrice: 1277778, modelSnapshot: snapshot(1277778) },
      { productId: 2, quantity: 1, unitPrice: 444444, modelSnapshot: snapshot(444444) },
    ];
    const subtotal = 1277778 + 444444;
    const member = Math.round(subtotal / 10);
    const order = {
      total: subtotal - member - 15000,
      discount: member + 15000,
      shippingFee: 0,
      shippingDiscountVnd: 0,
    };
    const shown = shownOrderPrices(items, order, {
      voucher: { source: 'member', discountPercent: 10 },
      eligibleProductIds: [1, 2],
    });
    expect(shown.lines[0]).toEqual({ unitVnd: 1150000, lineVnd: 1150000, listUnitVnd: 1277778 });
    expect(shown.lines[1]).toEqual({ unitVnd: 400000, lineVnd: 400000, listUnitVnd: 444444 });
    expect(shown.memberInPrices).toBe(true);
    expect(shown.subtotalVnd - shown.discountVnd).toBe(order.total);
    expect(shown.discountVnd).toBe(15000);
  });

  it('strikes the list price of a sale item and leaves other lines plain', () => {
    const items = [
      { productId: 1, quantity: 1, unitPrice: 700000, modelSnapshot: snapshot(800000) },
      { productId: 2, quantity: 1, unitPrice: 500000, modelSnapshot: snapshot(500000) },
    ];
    const shown = shownOrderPrices(items, { total: 1228000, shippingFee: 28000, shippingDiscountVnd: 0 }, null);
    expect(shown.lines[0].listUnitVnd).toBe(800000);
    expect(shown.lines[1].listUnitVnd).toBeNull();
    expect(shown.memberInPrices).toBe(false);
    expect(shown.discountVnd).toBe(0);
  });

  it('applies the member price only to the eligible items', () => {
    const items = [
      { productId: 1, quantity: 1, unitPrice: 900000, modelSnapshot: snapshot(900000) },
      { productId: 9, quantity: 1, unitPrice: 300000, modelSnapshot: snapshot(300000) },
    ];
    const shown = shownOrderPrices(
      items,
      { total: 1110000 },
      {
        voucher: { source: 'member', discountPercent: 10 },
        eligibleProductIds: [1],
      },
    );
    expect(shown.lines.map((line) => line.unitVnd)).toEqual([810000, 300000]);
    expect(shown.discountVnd).toBe(0);
  });
});
