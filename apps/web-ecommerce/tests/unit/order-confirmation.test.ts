import DatabaseProvider from '../../src/core/server/database/Database.Provider';
import OrderModel from '../../src/core/server/database/client/models/Order.Model';
import OrderService from '../../src/core/server/services/OrderService';
import FulfillmentService from '../../src/core/server/services/FulfillmentService';

// Orders wait for the shop's confirmation before their waybill (owner request 2026-12-02, as on TikTok Shop).
describe('order confirmation', () => {
  const rows = new Map<number, Record<string, unknown>>();
  const order = (id: number, fields: Record<string, unknown>) => {
    const row: Record<string, unknown> = {
      id,
      status: 'PROCESSING',
      confirmedAt: null,
      prepaidVnd: 0,
      upfrontDueVnd: 0,
      cancelRequest: null,
      fulfillmentMethod: 'COURIER_COD',
      ...fields,
    };
    row.update = jest.fn(async (change: Record<string, unknown>) => Object.assign(row, change));
    rows.set(id, row);
    return row;
  };
  beforeEach(() => {
    rows.clear();
    const transaction = { LOCK: { UPDATE: 'UPDATE' } };
    jest.spyOn(DatabaseProvider, 'getInstance').mockReturnValue({
      transaction: async (callback: (t: unknown) => Promise<unknown>) => callback(transaction),
    } as never);
    jest.spyOn(OrderModel, 'findByPk').mockImplementation(async (id) => (rows.get(Number(id)) ?? null) as never);
    jest.spyOn(OrderService, 'afterUpfrontPayment').mockReturnValue(undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('confirms paid and COD orders, and refuses unpaid, cancelling or finished ones with the reason', async () => {
    order(1, { prepaidVnd: 300000, upfrontDueVnd: 300000 });
    order(2, {});
    order(3, { prepaidVnd: 0, upfrontDueVnd: 300000 });
    order(4, { cancelRequest: { status: 'PENDING' } });
    order(5, { status: 'SHIPPED' });
    const result = await new OrderService().confirm([1, 2, 3, 4, 5, 2], 9);
    expect(result.confirmed).toEqual([1, 2]);
    expect(result.refused.map((row) => row.id)).toEqual([3, 4, 5]);
    expect(rows.get(1)).toMatchObject({ confirmedByUserId: 9 });
    expect(rows.get(3)!.confirmedAt).toBeNull();
    // The waybill is attempted only for the confirmed orders.
    expect((OrderService.afterUpfrontPayment as jest.Mock).mock.calls.map(([id]) => id)).toEqual([1, 2]);
  });

  it('makes no waybill for an order the shop has not confirmed', async () => {
    order(7, { prepaidVnd: 500000, upfrontDueVnd: 500000 });
    const create = jest.spyOn(FulfillmentService.prototype, 'createShipment');
    expect(await new FulfillmentService().autoCreateShipment(7)).toBeNull();
    expect(create).not.toHaveBeenCalled();
  });
});
