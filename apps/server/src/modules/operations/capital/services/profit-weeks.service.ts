import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { addDays, businessDay, weekStartOf } from '#common/domain/business-day.js';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { type IPeriod, periodOf } from '#common/domain/period.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import { type IProfitReport, ReportingFacade } from '../../reporting/index.js';
import type { CloseWeekDto, ProfitWeekDetailDto, ProfitWeekDto } from '../dto/profit-week.dto.js';
import { WeeklyProfitModel } from '../models/weekly-profit.model.js';
import { weekEndOf } from '../policies/profit.policy.js';
import { CapitalLock } from './capital.lock.js';
import { ProfitBook, type ProfitState } from './profit.book.js';

const DAYS_OF_WEEK = 7;

const toWeek = (state: ProfitState, weekStart: string, today: string): ProfitWeekDto => ({
  weekStart,
  weekEnd: weekEndOf(weekStart),
  isFinished: weekEndOf(weekStart) < today,
  result: state.resultsOf(weekStart)[0] ?? null,
  allocation: state.allocationOf(weekStart) ?? null,
  eligibleVnd: state.eligibleOf(weekStart),
});

/** What each week earned, once the owner checked it. What is done with the money later never changes it. */
@Injectable()
export class ProfitWeeksService {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    private readonly lock: CapitalLock,
    private readonly book: ProfitBook,
    private readonly reporting: ReportingFacade,
  ) {}

  /** The weeks that have a day in this period, the newest first; none that has not begun. */
  async list({ from, to }: IPeriod): Promise<ProfitWeekDto[]> {
    const state = await this.book.read();
    const today = businessDay(new Date());
    const weeks: ProfitWeekDto[] = [];
    for (
      let week = weekStartOf(to < today ? to : today);
      week >= weekStartOf(from);
      week = addDays(week, -DAYS_OF_WEEK)
    )
      weeks.push(toWeek(state, week, today));
    return weeks;
  }

  async get(weekStart: string): Promise<ProfitWeekDetailDto> {
    const report = await this.readReport(weekStart);
    const state = await this.book.read();
    return {
      ...toWeek(state, weekStart, businessDay(new Date())),
      report,
      results: state.resultsOf(weekStart),
      allocations: state.allocationsOf(weekStart),
    };
  }

  /** A new version beside the earlier ones. A week that is divided stays as it is until that is taken back. */
  async close(weekStart: string, closing: CloseWeekDto, actorUserId: number): Promise<ProfitWeekDto> {
    const today = businessDay(new Date());
    const reported = await this.readReport(weekStart);
    if (weekEndOf(weekStart) >= today)
      throw new ConflictError('The week is not over yet.', { reason: 'WEEK_NOT_FINISHED' });
    if (closing.source === 'REPORT' && reported.profitVnd === null)
      throw new ConflictError('The books cannot say yet what this week earned.', { reason: 'PROFIT_UNKNOWN' });
    if (closing.source === 'REPORT' && reported.profitVnd !== closing.expectedProfitVnd)
      throw new ConflictError('The profit changed. Look at the week again.', { reason: 'PROFIT_CHANGED' });
    const netProfitVnd = closing.source === 'REPORT' ? closing.expectedProfitVnd : closing.netProfitVnd;

    return this.unitOfWork.run(async (unit) => {
      await this.lock.take(unit);
      const before = await this.book.read(unit);
      const version = before.latestOf(weekStart)?.version ?? 0;
      if (closing.expectedVersion !== version)
        throw new ConflictError('Somebody closed this week before. Load it again.', { reason: 'WEEK_CHANGED' });
      if (before.allocationOf(weekStart))
        throw new ConflictError('The profit of this week is divided. Take that back first.', {
          reason: 'WEEK_ALLOCATED',
        });
      const { source, note } = closing;
      await WeeklyProfitModel.create(
        { weekStart, version: version + 1, netProfitVnd, source, note, actorUserId },
        { transaction: toSequelizeTransaction(unit) },
      );
      const week = toWeek(await this.book.read(unit), weekStart, today);
      const details = { version: version + 1, netProfitVnd, source };
      await this.auditLog.record(
        { actorUserId, action: 'capital.closeWeek', entityType: 'weekly_profit', entityId: weekStart, details },
        unit,
      );
      return week;
    });
  }

  private async readReport(weekStart: string): Promise<IProfitReport> {
    if (weekStartOf(weekStart) !== weekStart)
      throw new InvalidRequestError('A week is named by its Monday.', { reason: 'NOT_A_MONDAY' });
    return (await this.reporting.readProfit(periodOf({ from: weekStart, to: weekEndOf(weekStart) }))).profit;
  }
}
