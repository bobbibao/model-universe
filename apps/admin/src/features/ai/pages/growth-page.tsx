import { DataTable, formatVnd, type IDataTableColumn, ListPage, StatCard } from '@mu/ui';
import { useLoaderData } from 'react-router';
import { VERDICTS } from '../utils/agent-labels';
import { AD_PLATFORMS, loadScorecard, type Scorecard } from '../../marketing/utils/marketing';

export { loadScorecard as loader };

const COLUMNS: readonly IDataTableColumn<Scorecard['platforms'][number]>[] = [
  { key: 'platform', header: 'Nền tảng', isEssential: true, render: ({ platform }) => AD_PLATFORMS[platform] },
  { key: 'spendVnd', header: 'Chi tiêu', className: 'tabular-nums', render: ({ spendVnd }) => formatVnd(spendVnd) },
  {
    key: 'conversionValueVnd',
    header: 'Giá trị chuyển đổi',
    className: 'tabular-nums',
    render: ({ conversionValueVnd }) => formatVnd(conversionValueVnd),
  },
  {
    key: 'returnOnSpend',
    header: 'Doanh thu trên chi phí (ROAS)',
    className: 'tabular-nums',
    render: ({ returnOnSpend }) =>
      returnOnSpend === null ? '—' : returnOnSpend.toLocaleString('vi-VN', { maximumFractionDigits: 2 }),
  },
];

const paceText = ({ targetVnd, paceVnd, revenueVnd }: Scorecard): string => {
  if (targetVnd === null) return 'Chưa có mục tiêu doanh thu.';
  const target = `Mục tiêu ${formatVnd(targetVnd)}`;
  if (paceVnd === null) return `${target}.`;
  return `${target}; đến hôm nay cần ${formatVnd(paceVnd)} (${revenueVnd < paceVnd ? 'đang chậm' : 'đúng hoặc vượt tiến độ'}).`;
};

const outcomeText = ({ outcomes }: Scorecard): string =>
  (['positive', 'inconclusive', 'negative'] as const)
    .flatMap((verdict) => (outcomes[verdict] ? [`${VERDICTS[verdict]}: ${outcomes[verdict]}`] : []))
    .join(', ') || 'Chưa có kết quả đo lường trong tháng.';

/** The month against its goal, and what the campaigns of the agent brought and cost. */
export const Page = () => {
  const card = useLoaderData<typeof loadScorecard>();
  const [year, month] = card.month.split('-');
  return (
    <ListPage
      title="Kết quả tăng trưởng"
      subtitle={`Tháng ${month}/${year}`}
      stats={
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Doanh thu của cửa hàng" amountVnd={card.revenueVnd} detail={paceText(card)} />
          <StatCard label="Doanh thu từ chiến dịch của AI" amountVnd={card.attributedRevenueVnd} />
          <StatCard
            label="Lợi nhuận gộp tăng thêm (đã đo)"
            amountVnd={card.incrementalProfitVnd}
            detail={outcomeText(card)}
          />
          <StatCard
            label="Chi quảng cáo"
            amountVnd={card.spendVnd}
            detail={`Hạn mức tháng ${formatVnd(card.adCapVnd)}`}
          />
        </div>
      }
    >
      <DataTable
        title="Quảng cáo theo nền tảng"
        columns={COLUMNS}
        data={card.platforms}
        rowKey={({ platform }) => platform}
        emptyText="Tháng này chưa có kết quả quảng cáo theo nền tảng."
        labels={{ tableRegion: 'Quảng cáo theo nền tảng', recordCount: (count) => `${count} nền tảng` }}
      />
    </ListPage>
  );
};
