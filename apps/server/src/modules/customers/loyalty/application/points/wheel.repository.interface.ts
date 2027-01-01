import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IPeriod } from '#common/domain/period.js';
import type { IWheelPrize, IWheelPrizeTerms, WheelPrize } from '../../domain/points/wheel.policy.js';

/** What the wheel gave under one name. A prize that was renamed or deleted keeps the name its winners saw. */
export interface IPrizeWins {
  readonly label: string;
  readonly kind: WheelPrize['kind'];
  readonly wins: number;
  readonly points: number;
  readonly vouchers: number;
  /** Vouchers in an order that was not cancelled. */
  readonly usedVouchers: number;
  /** What those vouchers took off the orders, shipping included. */
  readonly discountVnd: number;
  /** What customers paid for those orders. */
  readonly revenueVnd: number;
}

export interface IDaySpins {
  /** `YYYY-MM-DD` */
  readonly day: string;
  readonly spins: number;
}

export interface IWheelRepository {
  /** In their order on the wheel, those that are off included. */
  list(transaction?: ITransaction): Promise<IWheelPrize[]>;
  /** The same; nobody else changes them until the transaction ends. */
  lock(transaction: ITransaction): Promise<IWheelPrize[]>;
  add(terms: IWheelPrizeTerms, transaction: ITransaction): Promise<IWheelPrize>;
  change(prize: IWheelPrize, transaction: ITransaction): Promise<void>;
  remove(id: number, transaction: ITransaction): Promise<void>;
  /** The most won first. */
  listWins(period: IPeriod): Promise<IPrizeWins[]>;
  /** Only days with a spin. */
  listDays(period: IPeriod): Promise<IDaySpins[]>;
  countPlayers(period: IPeriod): Promise<number>;
}

export const WHEEL_REPOSITORY = Symbol('WHEEL_REPOSITORY');
