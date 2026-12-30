import { dayText } from '../../reports/utils/report';
import type { CapitalPeriod, CapitalSummary } from './capital';

const COLUMNS: readonly (readonly [string, (period: CapitalPeriod) => string | number | null])[] = [
  ['Từ ngày', ({ from }) => dayText(from)],
  ['Đến ngày', ({ to }) => dayText(to)],
  ['Vốn góp đầu kỳ', (period) => period.openingCapitalVnd],
  ['Vốn ban đầu', (period) => period.initialCapitalVnd],
  ['Góp thêm', (period) => period.addedVnd],
  ['Rút vốn', (period) => period.withdrawnVnd],
  ['Vốn góp cuối kỳ', (period) => period.closingCapitalVnd],
  ['Chi nhập hàng', (period) => period.purchaseVnd],
  ['Chi vận hành', (period) => period.operatingVnd],
  ['Chi đầu tư và khác', (period) => period.investmentOtherVnd],
  ['Tổng đã chi', (period) => period.spentVnd],
  ['Lợi nhuận các tuần đã chốt', (period) => period.netProfitVnd],
  ['Tuần chưa chốt', (period) => period.missingWeeks],
  ['Lợi nhuận lũy kế', (period) => period.cumulativeProfitVnd],
  ['Giữ lại kinh doanh', (period) => period.reinvestedVnd],
  ['Phần chia cho chủ', (period) => period.distributedVnd],
  ['Đã trả chủ', (period) => period.paidVnd],
  ['Chờ trả chủ', (period) => period.pendingVnd],
  ['Lợi nhuận chưa chia', (period) => period.unallocatedVnd],
  ['Vốn kinh doanh cuối kỳ', (period) => period.businessCapitalVnd],
];

/** Every period, then the whole; a profit nobody closed stays empty, never 0. */
export const summaryRows = ({ periods, total }: CapitalSummary) => [
  ['Kỳ', ...COLUMNS.map(([header]) => header)],
  ...periods.map((period, index) => [index + 1, ...COLUMNS.map(([, valueOf]) => valueOf(period))]),
  ['Cả kỳ', ...COLUMNS.map(([, valueOf]) => valueOf(total))],
];
