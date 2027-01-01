import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { toSequelizeTransaction } from '#database/sequelize-transaction.js';
import type { AllocationDto, PayoutDto, WeeklyProfitDto } from '../dto/profit-week.dto.js';
import { ProfitAllocationModel } from '../models/profit-allocation.model.js';
import { ProfitPayoutModel } from '../models/profit-payout.model.js';
import { WeeklyProfitModel } from '../models/weekly-profit.model.js';
import { eligibleProfitVnd, unallocatedVnd } from '../policies/profit.policy.js';

const toResult = (row: WeeklyProfitModel): WeeklyProfitDto => ({
  version: row.version,
  netProfitVnd: Number(row.netProfitVnd),
  source: row.source,
  note: row.note,
  closedByUserId: row.actorUserId,
  createdAt: (row.createdAt as Date).toISOString(),
});

const toPayout = (row: ProfitPayoutModel, isReversed: boolean): PayoutDto => {
  const [amountVnd, fundBeforeVnd] = [
    Number(row.amountVnd),
    row.fundBeforeVnd === null ? null : Number(row.fundBeforeVnd),
  ];
  return {
    id: row.id as number,
    amountVnd,
    paidOn: row.paidOn,
    paymentMethod: row.paymentMethod,
    fundBeforeVnd,
    fundAfterVnd: fundBeforeVnd === null ? null : fundBeforeVnd - amountVnd,
    note: row.note,
    reversesId: row.reversesId,
    isReversed,
    paidByUserId: row.actorUserId,
    createdAt: (row.createdAt as Date).toISOString(),
  };
};

/** The profit of all weeks and what was done with it, as it stood when it was read. A year adds about fifty weeks. */
export class ProfitState {
  constructor(
    private readonly results: readonly WeeklyProfitModel[],
    private readonly allocationRows: readonly ProfitAllocationModel[],
    private readonly payoutRows: readonly ProfitPayoutModel[],
  ) {}

  /** Of a week, the newest version first. */
  resultsOf(weekStart: string): WeeklyProfitDto[] {
    return this.results.filter((row) => row.weekStart === weekStart).map(toResult);
  }

  /** The row of the latest version. */
  latestOf(weekStart: string): WeeklyProfitModel | undefined {
    return this.results.find((row) => row.weekStart === weekStart);
  }

  /** The latest version of every closed week. */
  get weeks(): { readonly weekStart: string; readonly netProfitVnd: number }[] {
    const latest = this.results.filter((row) => this.latestOf(row.weekStart) === row);
    return latest.map(({ weekStart, netProfitVnd }) => ({ weekStart, netProfitVnd: Number(netProfitVnd) }));
  }

  /** Every entry; one that was taken back and its opposite are zero together. */
  get allocations() {
    return this.allocationRows.map(({ weekStart, eligibleVnd, reinvestVnd, withdrawVnd }) => ({
      weekStart,
      eligibleVnd: Number(eligibleVnd),
      reinvestVnd: Number(reinvestVnd),
      withdrawVnd: Number(withdrawVnd),
    }));
  }

  get payouts() {
    return this.payoutRows.map(({ paidOn, amountVnd }) => ({ paidOn, amountVnd: Number(amountVnd) }));
  }

  /** Of a week, those that were taken back too, the newest first. */
  allocationsOf(weekStart: string): AllocationDto[] {
    return this.allocationRows
      .filter((row) => row.weekStart === weekStart && row.reversesId === null)
      .map((row) => this.toAllocation(row));
  }

  findAllocation(id: number): AllocationDto | undefined {
    const row = this.allocationRows.find((known) => known.id === id && known.reversesId === null);
    return row && this.toAllocation(row);
  }

  /** The allocation of the week that counts. */
  allocationOf(weekStart: string): AllocationDto | undefined {
    return this.allocationsOf(weekStart).find(({ isReversed }) => !isReversed);
  }

  payoutByKey(requestKey: string): ProfitPayoutModel | undefined {
    return this.payoutRows.find((row) => row.requestKey === requestKey);
  }

  /** What can be divided of a closed week that is not divided yet. */
  eligibleOf(weekStart: string): number | null {
    const result = this.latestOf(weekStart);
    if (!result || this.allocationOf(weekStart)) return null;
    return eligibleProfitVnd(Number(result.netProfitVnd), unallocatedVnd(this.weeks, this.allocations));
  }

  private toAllocation(row: ProfitAllocationModel): AllocationDto {
    const id = row.id as number;
    const reversal = this.allocationRows.find(({ reversesId }) => reversesId === id);
    const reversedPayouts = new Set(this.payoutRows.map(({ reversesId }) => reversesId));
    const payouts = this.payoutRows
      .filter(({ allocationId }) => allocationId === id)
      .map((payout) => toPayout(payout, reversedPayouts.has(payout.id as number)));
    const paidVnd = payouts.reduce((sum, { amountVnd }) => sum + amountVnd, 0);
    const withdrawVnd = Number(row.withdrawVnd);
    return {
      id,
      weekStart: row.weekStart,
      netProfitVnd: Number(row.netProfitVnd),
      lossOffsetVnd: Number(row.lossOffsetVnd),
      eligibleVnd: Number(row.eligibleVnd),
      reinvestBps: row.reinvestBps,
      reinvestVnd: Number(row.reinvestVnd),
      withdrawVnd,
      paidVnd,
      pendingVnd: reversal ? 0 : withdrawVnd - paidVnd,
      note: row.note,
      isReversed: reversal !== undefined,
      reversalNote: reversal?.note ?? null,
      allocatedByUserId: row.actorUserId,
      createdAt: (row.createdAt as Date).toISOString(),
      payouts,
    };
  }
}

@Injectable()
export class ProfitBook {
  /** Inside a transaction that writes, take the lock first. */
  async read(unit?: ITransaction): Promise<ProfitState> {
    const transaction = unit ? toSequelizeTransaction(unit) : null;
    const [results, allocations, payouts] = [
      await WeeklyProfitModel.findAll({ order: [['version', 'DESC']], transaction }),
      await ProfitAllocationModel.findAll({ order: [['id', 'DESC']], transaction }),
      await ProfitPayoutModel.findAll({ order: [['id', 'DESC']], transaction }),
    ];
    return new ProfitState(results, allocations, payouts);
  }
}
