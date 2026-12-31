import { Injectable } from '@nestjs/common';
import { Op } from 'sequelize';
import { businessDay } from '#common/domain/business-day.js';
import type { IPeriod } from '#common/domain/period.js';
import { FinanceFacade } from '../../finance/index.js';
import { ReportingFacade } from '../../reporting/index.js';
import type { SummaryDto } from '../dto/summary.dto.js';
import { CapitalEntryModel } from '../models/capital-entry.model.js';
import { type ICapitalFacts, type PeriodUnit, splitDays, summarizeDays } from '../policies/summary.policy.js';
import { ProfitBook } from './profit.book.js';

/** Capital, spending and profit side by side, for the whole period and week by week or month by month. */
@Injectable()
export class SummaryService {
  constructor(
    private readonly finance: FinanceFacade,
    private readonly reporting: ReportingFacade,
    private readonly book: ProfitBook,
  ) {}

  async of(period: IPeriod, groupBy: PeriodUnit): Promise<SummaryDto> {
    const { from, to } = period;
    const [entries, spending, state, { stock }] = await Promise.all([
      CapitalEntryModel.findAll({ where: { effectiveOn: { [Op.lte]: to } } }),
      this.finance.listSpending(period),
      this.book.read(),
      this.reporting.readProfit(period),
    ]);
    const facts: ICapitalFacts = {
      entries: entries.map(({ kind, effectiveOn, amountVnd }) => ({
        kind,
        day: effectiveOn,
        amountVnd: Number(amountVnd),
      })),
      spending,
      weeks: state.weeks,
      allocations: state.allocations,
      payouts: state.payouts,
    };
    const today = businessDay(new Date());
    return {
      groupBy,
      total: summarizeDays(facts, { from, to }, today),
      periods: splitDays({ from, to }, groupBy).map((days) => summarizeDays(facts, days, today)),
      stock: {
        asOf: stock.asOf.toISOString(),
        units: stock.units,
        valueVnd: stock.referenceValueVnd,
        uncostedUnits: stock.uncostedUnits,
      },
    };
  }
}
