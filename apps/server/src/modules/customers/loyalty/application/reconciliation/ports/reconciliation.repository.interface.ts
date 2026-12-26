import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IPromotionReport } from '../../../domain/reconciliation/reconciliation.policy.js';

export interface IReconciliation {
  readonly id: number;
  /** `2026-12-24`, in the shop. */
  readonly day: string;
  readonly report: IPromotionReport;
  readonly problemCount: number;
  readonly createdAt: Date;
}

/** Counts from orders, points and prices; the policy is added by the caller. */
export type PromotionFigures = Pick<IPromotionReport, 'orders' | 'problems'> & {
  readonly points: Omit<IPromotionReport['points'], 'reserveVnd'>;
};

export interface IReconciliationRepository {
  /** The latest day first. */
  listLatest(limit: number): Promise<IReconciliation[]>;
  has(day: string): Promise<boolean>;
  collect(start: Date, end: Date): Promise<PromotionFigures>;
  /** `false`, and nothing written, when the day has its report already. */
  add(report: Pick<IReconciliation, 'day' | 'report' | 'problemCount'>, transaction: ITransaction): Promise<boolean>;
}

export const RECONCILIATION_REPOSITORY = Symbol('RECONCILIATION_REPOSITORY');
