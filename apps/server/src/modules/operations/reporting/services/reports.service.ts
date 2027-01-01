import { Inject, Injectable } from '@nestjs/common';
import { businessDay } from '#common/domain/business-day.js';
import type { IPeriod } from '#common/domain/period.js';
import { type PeriodSummary, periodBefore, seriesOf, summarize } from '../reports/business-report.js';
import { type IMonthlyFigures, type IReportRecords, REPORT_RECORDS } from '../interfaces/report-records.interface.js';
import { stockValue } from '../reports/stock-value.js';

export interface IBusinessReport {
  readonly from: string;
  readonly to: string;
  readonly previousFrom: string;
  readonly previousTo: string;
  readonly current: PeriodSummary;
  readonly previous: PeriodSummary;
  readonly granularity: 'day' | 'month';
  readonly series: ReturnType<typeof seriesOf>['points'];
  readonly stock: ReturnType<typeof stockValue>;
}

/** `YYYY-MM` of this month and the ones before it, the oldest first. */
const lastMonths = (count: number, now: Date): string[] => {
  const [year = 0, month = 0] = businessDay(now).split('-').map(Number);
  return Array.from({ length: count }, (_, index) =>
    new Date(Date.UTC(year, month - count + index, 1)).toISOString().slice(0, 'YYYY-MM'.length),
  );
};

@Injectable()
export class ReportsService {
  constructor(@Inject(REPORT_RECORDS) private readonly records: IReportRecords) {}

  /** What the shop sold, spent and earned in a period, beside the period before. */
  async business(period: IPeriod): Promise<IBusinessReport> {
    const before = periodBefore(period);
    const { facts, stock } = await this.records.readFacts({ startsAt: before.startsAt, endsAt: period.endsAt });
    const { granularity, points: series } = seriesOf(facts, period);
    return {
      from: period.from,
      to: period.to,
      previousFrom: before.from,
      previousTo: before.to,
      current: summarize(facts, period),
      previous: summarize(facts, before),
      granularity,
      series,
      stock: stockValue(stock, new Date()),
    };
  }

  monthly(count: number): Promise<IMonthlyFigures[]> {
    return this.records.listMonths(lastMonths(count, new Date()));
  }
}
