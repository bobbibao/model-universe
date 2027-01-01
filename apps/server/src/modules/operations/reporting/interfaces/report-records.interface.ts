import type { IPeriod } from '#common/domain/period.js';
import type { IReportFacts } from '../reports/business-report.js';
import type { IStockedProduct } from '../reports/stock-value.js';

export interface IMonthlyFigures {
  /** `YYYY-MM` in Vietnam. */
  readonly month: string;
  readonly revenueVnd: number;
  readonly orders: number;
  readonly discountVnd: number;
  readonly newCustomers: number;
  readonly importCostVnd: number;
}

export interface IBestProduct {
  readonly productId: number;
  readonly name: string;
  readonly quantity: number;
  readonly revenueVnd: number;
}

export interface IBestCustomer {
  readonly userId: number;
  readonly name: string;
  readonly email: string;
  readonly orders: number;
  readonly spentVnd: number;
}

export interface ISlice {
  readonly label: string;
  readonly value: number;
}

export interface IDistributions {
  readonly orderStatus: readonly ISlice[];
  readonly categoryShare: readonly ISlice[];
  readonly stockAvailability: { readonly inStock: number; readonly outOfStock: number };
  readonly userRoles: readonly ISlice[];
}

/** Work that waits for the shop, by where it is done. */
export interface IWaitingWork {
  readonly returns: number;
  readonly holds: number;
  readonly buybacks: number;
  readonly pawns: number;
  readonly partners: number;
  readonly partnerListings: number;
  readonly contacts: number;
  readonly pointClaims: number;
  readonly priceApprovals: number;
  readonly applicationProposals: number;
}

/**
 * A report reads the tables of many modules in one look: asked one facade after another, a payment in between would
 * show in one number and not in the next.
 */
export interface IReportRecords {
  readFacts(
    range: Pick<IPeriod, 'startsAt' | 'endsAt'>,
  ): Promise<{ readonly facts: IReportFacts; readonly stock: readonly IStockedProduct[] }>;
  /** Of these months, `YYYY-MM`; a month without anything is all 0. Cancelled orders do not count. */
  listMonths(months: readonly string[]): Promise<IMonthlyFigures[]>;
  listBestProducts(limit: number): Promise<IBestProduct[]>;
  listBestCustomers(limit: number): Promise<IBestCustomer[]>;
  readDistributions(): Promise<IDistributions>;
  countWaitingWork(): Promise<IWaitingWork>;
}

export const REPORT_RECORDS = Symbol('REPORT_RECORDS');
