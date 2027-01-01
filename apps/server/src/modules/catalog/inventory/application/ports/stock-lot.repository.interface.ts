import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { ICostOfGoods, ILotUnits, IUnitsOfLot } from '../../domain/stock-lot.js';
import type { IStockCause } from '../../domain/stock-movement.js';

/** Where units of lots went or came back from, and whose they were. */
export interface ILotUse {
  readonly cause: IStockCause;
  readonly owner: IStockCause;
}

interface ILotOrder {
  readonly orderId: number;
  readonly quantity: number;
  readonly returned: number;
  readonly status: 'PROCESSING' | 'SHIPPED' | 'DELIVERED';
  readonly unitPriceVnd: number | null;
}

export interface IStockLotBalance extends IUnitsOfLot {
  readonly unitsLeft: number;
  readonly reservedUnits: number;
  readonly orders: readonly ILotOrder[];
}

/** The caller holds the lock on the product, so nobody else changes its lots. */
export interface IStockLotRepository {
  listBalances(productId: number): Promise<readonly IStockLotBalance[]>;
  add(productId: number, units: ILotUnits, transaction: ITransaction): Promise<void>;
  /** The lots with units left, the oldest first. */
  listLeft(productId: number, transaction: ITransaction): Promise<IUnitsOfLot[]>;
  /** What the owner took and did not give back, the newest lot first; of one product, or of all. */
  listOwned(owner: IStockCause, productId: number | null, transaction: ITransaction): Promise<IUnitsOfLot[]>;
  take(units: readonly IUnitsOfLot[], use: ILotUse, transaction: ITransaction): Promise<void>;
  giveBack(units: readonly IUnitsOfLot[], use: ILotUse, transaction: ITransaction): Promise<void>;
  /** The units stay out of stock and belong to somebody else. */
  passOn(units: readonly IUnitsOfLot[], from: IStockCause, to: IStockCause, transaction: ITransaction): Promise<void>;
  /** What came back with a return still counts, what a cancelled order gave back does not. */
  costsOfOrders(orderIds: readonly number[], transaction?: ITransaction): Promise<ICostOfGoods[]>;
}

export const STOCK_LOT_REPOSITORY = Symbol('STOCK_LOT_REPOSITORY');
