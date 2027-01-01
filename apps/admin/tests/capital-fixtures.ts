import type {
  Allocation,
  CapitalEntry,
  CapitalPeriod,
  CapitalSummary,
  Payout,
  ProfitWeek,
  ProfitWeekDetail,
} from '../src/features/capital/utils/capital';

const AT = '2026-12-21T03:00:00.000Z';

export const periodOf = (values: Partial<CapitalPeriod> = {}): CapitalPeriod => ({
  ...{ from: '2026-12-14', to: '2026-12-20', openingCapitalVnd: 100_000_000, initialCapitalVnd: 0 },
  ...{ addedVnd: 20_000_000, withdrawnVnd: 5_000_000, closingCapitalVnd: 115_000_000 },
  ...{ purchaseVnd: 40_000_000, operatingVnd: 6_000_000, investmentOtherVnd: 1_000_000, spentVnd: 47_000_000 },
  ...{ netProfitVnd: 10_000_000, missingWeeks: 0, cumulativeProfitVnd: 10_000_000, reinvestedVnd: 7_000_000 },
  ...{ distributedVnd: 3_000_000, unallocatedVnd: 0, paidVnd: 1_000_000, pendingVnd: 2_000_000 },
  ...{ openingBusinessCapitalVnd: 100_000_000, internalCapitalVnd: 7_000_000, businessCapitalVnd: 122_000_000 },
  ...values,
});

export const capitalSummary = (values: Partial<CapitalSummary> = {}): CapitalSummary => ({
  groupBy: 'week',
  total: periodOf({ from: '2026-12-01', to: '2026-12-24', missingWeeks: 1 }),
  periods: [
    periodOf(),
    periodOf({ from: '2026-12-21', to: '2026-12-24', netProfitVnd: null, missingWeeks: 0, spentVnd: 0 }),
  ],
  stock: { asOf: AT, units: 12, valueVnd: 30_000_000, uncostedUnits: 1 },
  ...values,
});

export const capitalEntry = (values: Partial<CapitalEntry> = {}): CapitalEntry => ({
  ...{ id: 4, kind: 'ADD', contributor: 'Lan', amountVnd: 20_000_000, effectiveOn: '2026-12-15' },
  ...{ paymentMethod: 'BANK_TRANSFER', note: 'Góp tháng 12', reversesId: null, isReversed: false },
  ...{ recordedByUserId: 7, createdAt: AT },
  ...values,
});

export const payoutOf = (values: Partial<Payout> = {}): Payout => ({
  ...{ id: 9, amountVnd: 1_000_000, paidOn: '2026-12-22', paymentMethod: 'CASH', note: 'Rút lần 1' },
  ...{ fundBeforeVnd: 8_000_000, fundAfterVnd: 7_000_000, reversesId: null, isReversed: false },
  ...{ paidByUserId: 7, createdAt: AT },
  ...values,
});

export const allocationOf = (values: Partial<Allocation> = {}): Allocation => ({
  ...{ id: 3, weekStart: '2026-12-14', netProfitVnd: 10_000_000, lossOffsetVnd: 0, eligibleVnd: 10_000_000 },
  ...{ reinvestBps: 7_000, reinvestVnd: 7_000_000, withdrawVnd: 3_000_000, paidVnd: 0, pendingVnd: 3_000_000 },
  ...{ note: 'Chia 70/30', isReversed: false, reversalNote: null, allocatedByUserId: 7, createdAt: AT, payouts: [] },
  ...values,
});

const closed: NonNullable<ProfitWeek['result']> = {
  ...{ version: 1, netProfitVnd: 10_000_000, source: 'REPORT', note: 'Theo sổ', closedByUserId: 7, createdAt: AT },
};

export const profitWeek = (values: Partial<ProfitWeek> = {}): ProfitWeek => ({
  ...{ weekStart: '2026-12-14', weekEnd: '2026-12-20', isFinished: true, result: closed },
  ...{ allocation: null, eligibleVnd: 10_000_000 },
  ...values,
});

export const weekDetail = (values: Partial<ProfitWeekDetail> = {}): ProfitWeekDetail => ({
  ...profitWeek(),
  report: {
    ...{ netRevenueVnd: 30_000_000, cogsVnd: 15_000_000, expenseVnd: 5_000_000, profitVnd: 10_000_000, orders: 8 },
    quality: {
      ...{ missingCostUnits: 0, missingRestockUnits: 0, missingListUnits: 0, unreviewedOrders: 0, partnerUnits: 0 },
      ...{ mismatchOrders: 0, missingDeliveryDates: 0 },
    },
  },
  results: [closed],
  allocations: [],
  ...values,
});
