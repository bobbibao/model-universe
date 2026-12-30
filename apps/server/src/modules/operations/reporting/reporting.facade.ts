import { Injectable } from '@nestjs/common';
import type { IPeriod } from '#common/domain/period.js';
import type { PeriodSummary } from './reports/business-report.js';
import { type IBusinessReport, ReportsService } from './services/reports.service.js';

/** From revenue to profit; `null` stands for what cannot be known yet, and `quality` says why. */
export type IProfitReport = Pick<
  PeriodSummary,
  'netRevenueVnd' | 'cogsVnd' | 'expenseVnd' | 'profitVnd' | 'orders' | 'quality'
>;

@Injectable()
export class ReportingFacade {
  constructor(private readonly reports: ReportsService) {}

  /** What a period earned, and what the shelf is worth now: nobody knows what it was worth on an earlier day. */
  async readProfit(period: IPeriod): Promise<{ profit: IProfitReport; stock: IBusinessReport['stock'] }> {
    const { current, stock } = await this.reports.business(period);
    const { netRevenueVnd, cogsVnd, expenseVnd, profitVnd, orders, quality } = current;
    return { profit: { netRevenueVnd, cogsVnd, expenseVnd, profitVnd, orders, quality }, stock };
  }
}
