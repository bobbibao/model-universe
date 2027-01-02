import { DataTable, FormPageSection, type IDataTableColumn, ListPage, Money, Select, StatCard } from '@mu/ui';
import { Link, type LoaderFunctionArgs, useLoaderData, useNavigation, useSearchParams } from 'react-router';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { percentText, type RecommendationReport, STRATEGY_LABELS, SURFACE_LABELS } from '../utils/recommendation';
import { SettingsForm } from '../components/settings-form';

const PERIODS = [7, 14, 30, 90] as const;
const DEFAULT_DAYS = 30;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const asked = Number(new URL(request.url).searchParams.get('days'));
  const days = PERIODS.find((known) => known === asked) ?? DEFAULT_DAYS;
  const [report, settings] = await Promise.all([
    shopApi.GET('/api/v1/admin/recommendations/report', { params: { query: { days } } }),
    shopApi.GET('/api/v1/admin/recommendations/settings'),
  ]);
  return { report: bodyOf(report), settings: bodyOf(settings) };
};

type Counts = Pick<RecommendationReport['totals'], 'impressions' | 'clicks' | 'addToCarts' | 'ctrPercent'>;
type ProductRow = RecommendationReport['topProducts'][number];

const COUNT_COLUMNS: readonly IDataTableColumn<Counts>[] = [
  { key: 'impressions', header: 'Hiển thị', render: ({ impressions }) => impressions.toLocaleString('vi-VN') },
  { key: 'clicks', header: 'Lượt nhấp', render: ({ clicks }) => clicks.toLocaleString('vi-VN') },
  { key: 'addToCarts', header: 'Thêm giỏ', render: ({ addToCarts }) => addToCarts.toLocaleString('vi-VN') },
  { key: 'ctrPercent', header: 'Tỉ lệ nhấp', render: ({ ctrPercent }) => percentText(ctrPercent) },
];

const PRODUCT_COLUMNS: readonly IDataTableColumn<ProductRow>[] = [
  {
    key: 'name',
    header: 'Mô hình',
    isEssential: true,
    className: 'min-w-48',
    render: ({ productId, name, brandName, scale }) => (
      <>
        <Link to={`/products/${productId}`} className="font-medium hover:underline">
          {name}
        </Link>
        <span className="block text-xs text-muted dark:text-bodydark">
          {[brandName, scale].filter(Boolean).join(' · ')}
        </span>
      </>
    ),
  },
  {
    key: 'listPriceVnd',
    header: 'Giá bán',
    render: ({ listPriceVnd }) => <Money amountVnd={listPriceVnd} size="sm" />,
  },
  { key: 'stock', header: 'Tồn kho', render: ({ stock }) => stock },
  ...COUNT_COLUMNS,
];

interface ICountsTableProps {
  readonly title: string;
  readonly header: string;
  readonly rows: readonly (Counts & { readonly label: string })[];
}

const CountsTable = ({ title, header, rows }: ICountsTableProps) => (
  <DataTable
    title={title}
    columns={[
      { key: 'label', header, isEssential: true, className: 'min-w-44', render: ({ label }) => label },
      ...COUNT_COLUMNS,
    ]}
    data={rows}
    rowKey={({ label }) => label}
    labels={{ tableRegion: title }}
  />
);

/** What customers do with recommended products, and what decides their order. */
export const Page = () => {
  const { report, settings } = useLoaderData<typeof loader>();
  const { days, totals, byStrategy, bySurface, topProducts, topSearches } = report;
  const [, setSearch] = useSearchParams();
  const isLoading = useNavigation().state === 'loading';

  return (
    <ListPage
      title="Gợi ý thông minh"
      subtitle="Khách làm gì với sản phẩm được gợi ý"
      actions={
        <Select
          aria-label="Khoảng thời gian"
          className="sm:w-44"
          disabled={isLoading}
          value={String(days)}
          options={PERIODS.map((period) => ({ value: String(period), label: `${period} ngày qua` }))}
          onValueChange={(value) => {
            setSearch(value === String(DEFAULT_DAYS) ? {} : { days: value });
          }}
        />
      }
      stats={
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-5">
          <StatCard label="Lượt hiển thị" value={totals.impressions.toLocaleString('vi-VN')} className="p-3.5" />
          <StatCard
            label="Lượt nhấp"
            value={totals.clicks.toLocaleString('vi-VN')}
            detail={`${percentText(totals.ctrPercent)} lượt hiển thị`}
            className="p-3.5"
          />
          <StatCard label="Thêm vào giỏ" value={totals.addToCarts.toLocaleString('vi-VN')} className="p-3.5" />
          <StatCard
            label="Tín hiệu khác"
            value={totals.behaviorSignals.toLocaleString('vi-VN')}
            detail="Xem, tìm kiếm, thêm giỏ ngoài gợi ý"
            className="p-3.5"
          />
          <StatCard label="Phiên truy cập" value={totals.sessions.toLocaleString('vi-VN')} className="p-3.5" />
        </div>
      }
    >
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <CountsTable
            title="Theo cách gợi ý"
            header="Cách gợi ý"
            rows={byStrategy.map((row) => ({ ...row, label: STRATEGY_LABELS[row.strategy] }))}
          />
          <CountsTable
            title="Theo vị trí"
            header="Vị trí"
            rows={bySurface.map((row) => ({ ...row, label: SURFACE_LABELS[row.surface] }))}
          />
          <DataTable
            title="Sản phẩm được quan tâm nhất"
            columns={PRODUCT_COLUMNS}
            data={topProducts}
            rowKey={({ productId }) => productId}
            isRowLink
            emptyText="Chưa có tương tác nào trong kỳ."
            labels={{ tableRegion: 'Sản phẩm được quan tâm nhất' }}
          />
          <FormPageSection title="Từ khóa khách hay tìm" className="p-4 sm:p-5">
            {topSearches.length === 0 ? <p className="text-sm">Chưa có lượt tìm nào trong kỳ.</p> : null}
            <ul className="flex flex-wrap gap-2 text-sm">
              {topSearches.map(({ query, count }) => (
                <li key={query} className="rounded-control bg-fill px-3 py-1 wrap-anywhere dark:bg-meta-4">
                  {query} <b>×{count}</b>
                </li>
              ))}
            </ul>
          </FormPageSection>
        </div>
        <FormPageSection
          title="Cách xếp hạng"
          description="Thay đổi có hiệu lực ngay trên cửa hàng."
          className="p-4 sm:p-5"
        >
          <SettingsForm settings={settings} />
        </FormPageSection>
      </div>
    </ListPage>
  );
};
