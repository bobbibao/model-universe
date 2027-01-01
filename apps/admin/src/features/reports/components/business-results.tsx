import {
  BarChartCard,
  Button,
  DonutChartCard,
  formatCompactVnd,
  formatDate,
  FormPageSection,
  formatVnd,
  LineChartCard,
  Money,
  Select,
} from '@mu/ui';
import { type ReactNode, useState } from 'react';
import { Link } from 'react-router';
import { ProfitStatement } from './profit-statement';
import { downloadCsv } from '../../../lib/utils/csv';
import { CATEGORY_LABELS } from '../../finance/utils/cost';
import { benefitsOf, type BusinessReport, countText, dayText } from '../utils/report';
import { reportRows } from '../utils/report-file';

const UNKNOWN = 'Chưa đủ dữ liệu';

const Amounts = ({ rows }: { readonly rows: ReturnType<typeof benefitsOf> }) => (
  <dl className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
    {rows.map(({ label, amountVnd, isTotal }) => (
      <div key={label} className={`flex justify-between gap-4 py-2 ${isTotal ? 'font-semibold' : ''}`}>
        <dt>{label}</dt>
        <dd className="shrink-0 text-right">
          {amountVnd === null ? UNKNOWN : <Money amountVnd={amountVnd} size="sm" />}
        </dd>
      </div>
    ))}
  </dl>
);

const Note = ({ children }: { readonly children: ReactNode }) => (
  <p className="text-xs text-muted dark:text-bodydark">{children}</p>
);

const MEASURES = {
  netRevenueVnd: 'Doanh thu thuần',
  profitVnd: 'Lợi nhuận',
  verifiedCashNetVnd: 'Tiền thu ròng',
  expenseVnd: 'Chi phí',
} as const;
type Measure = keyof typeof MEASURES;

const Trend = ({ report: { series, granularity } }: { readonly report: BusinessReport }) => {
  const [measure, setMeasure] = useState<Measure>('netRevenueVnd');
  const unit = granularity === 'day' ? 'ngày' : 'tháng';
  return (
    <LineChartCard
      title={`${MEASURES[measure]} theo ${unit}`}
      subtitle={measure === 'profitVnd' ? 'Kỳ chưa đủ dữ liệu đối soát được để trống.' : undefined}
      headerAction={
        <Select
          aria-label="Chỉ số của biểu đồ"
          className="w-44"
          value={measure}
          options={(Object.keys(MEASURES) as Measure[]).map((value) => ({ value, label: MEASURES[value] }))}
          onValueChange={(next) => {
            setMeasure(next as Measure);
          }}
        />
      }
      categories={series.map(({ date }) =>
        granularity === 'day' ? dayText(date).slice(0, 'DD/MM'.length) : dayText(date).slice('DD/'.length),
      )}
      seriesName={MEASURES[measure]}
      values={series.map((point) => point[measure])}
      formatValue={(value) => formatCompactVnd(value)}
      height={290}
      emptyLabel="Chưa có số liệu trong kỳ"
    />
  );
};

const BestSellers = ({ report: { current } }: { readonly report: BusinessReport }) => {
  const [isByAmount, setIsByAmount] = useState(false);
  const products = isByAmount ? current.topProductsByRevenue : current.topProducts;
  return (
    <BarChartCard
      title="Mô hình bán chạy"
      subtitle="Hàng đã giao trong kỳ. Tiền hàng tính trước mã ưu đãi và hoàn tiền."
      headerAction={
        <Select
          aria-label="Xếp hạng theo"
          className="w-40"
          value={isByAmount ? 'amount' : 'quantity'}
          options={[
            { value: 'quantity', label: 'Số lượng' },
            { value: 'amount', label: 'Tiền hàng' },
          ]}
          onValueChange={(value) => {
            setIsByAmount(value === 'amount');
          }}
        />
      }
      isHorizontal
      categories={products.map(({ name }) => name)}
      seriesName={isByAmount ? 'Tiền hàng' : 'Số lượng'}
      values={products.map(({ quantity, merchandiseVnd }) => (isByAmount ? merchandiseVnd : quantity))}
      formatValue={(value) => (isByAmount ? formatCompactVnd(value) : countText(value))}
      height={Math.max(200, products.length * 40)}
      emptyLabel="Chưa giao hàng nào trong kỳ"
    />
  );
};

const Expenses = ({ report: { current } }: { readonly report: BusinessReport }) => {
  // Reversals can leave a group below zero, which no slice can show; the section beside it lists every group.
  const groups = current.expenseGroups.filter(({ amountVnd }) => amountVnd > 0);
  return (
    <DonutChartCard
      title="Cơ cấu chi phí"
      subtitle={`Tổng ${formatVnd(current.expenseVnd)}, đã bù trừ các khoản đảo`}
      labels={groups.map(({ category }) => CATEGORY_LABELS[category])}
      values={groups.map(({ amountVnd }) => amountVnd)}
      formatValue={formatVnd}
      height={260}
      emptyLabel="Chưa ghi nhận chi phí nào trong kỳ"
    />
  );
};

const Stock = ({ stock }: Pick<BusinessReport, 'stock'>) => (
  <FormPageSection
    title="Vốn trong kho hiện tại"
    actions={
      <Button asChild size="sm" variant="secondary">
        <Link to="/products/report">Mở báo cáo kho</Link>
      </Button>
    }
  >
    <dl className="grid grid-cols-2 gap-4 text-sm">
      <div>
        <dt className="text-muted dark:text-bodydark">Sản phẩm trong kho</dt>
        <dd className="text-lg font-semibold">{stock.units}</dd>
      </div>
      <div>
        <dt className="text-muted dark:text-bodydark">Giá trị tham chiếu</dt>
        <dd>
          <Money amountVnd={stock.referenceValueVnd} size="lg" />
        </dd>
      </div>
    </dl>
    <Note>
      {stock.uncostedUnits} sản phẩm thiếu giá vốn · {stock.undatedUnits} sản phẩm chưa có ngày nhập. Số tồn là lúc này,
      không phải cuối kỳ đã chọn.
    </Note>
    {stock.aging.length > 0 ? (
      <div className="space-y-2 text-sm">
        <h3 className="font-semibold">Hơn 90 ngày chưa nhập thêm</h3>
        <ul className="space-y-1">
          {stock.aging.map(({ id, name, stock: units, lastReceivedAt }) => (
            <li key={id} className="flex justify-between gap-4">
              <Link to={`/products/${id}`} className="wrap-anywhere hover:underline">
                {name}
              </Link>
              <span className="shrink-0 text-muted dark:text-bodydark">
                {units} chiếc · {formatDate(lastReceivedAt)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    ) : null}
  </FormPageSection>
);

/** What the shop earned in a period. Every figure comes from the server; what nobody can know yet says so. */
export const BusinessResults = ({ report }: { readonly report: BusinessReport }) => {
  const { current, from, to } = report;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <p className="text-muted dark:text-bodydark">
          {dayText(from)} đến {dayText(to)}, so với {dayText(report.previousFrom)} đến {dayText(report.previousTo)}
        </p>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            downloadCsv(`bao-cao-kinh-doanh_${from}_${to}.csv`, reportRows(report));
          }}
        >
          Tải báo cáo (CSV)
        </Button>
      </div>
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Trend report={report} />
        <ProfitStatement report={report} />
      </div>
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        <FormPageSection title="Ưu đãi đã dùng" description="Theo đơn đã giao" className="p-4 sm:p-5">
          <Amounts rows={benefitsOf(current)} />
          <Note>
            {current.quality.missingListUnits > 0
              ? `${current.quality.missingListUnits} sản phẩm thiếu giá gốc lúc bán nên chưa tính được tổng ưu đãi. `
              : ''}
            Cửa hàng chịu {formatVnd(current.promotions.confirmedShopFundedVnd)} theo các đơn có ghi nguồn ưu đãi.
          </Note>
        </FormPageSection>
        <Expenses report={report} />
        <BestSellers report={report} />
        <Stock stock={report.stock} />
      </div>
      <details className="text-sm">
        <summary className="min-h-11 cursor-pointer py-2 font-medium">Cách tính</summary>
        <div className="space-y-2 text-muted dark:text-bodydark">
          <p>
            Tiền thu ròng gồm cả cọc và tiền giữ hàng đã xác nhận, trừ tiền hoàn. Giá bán đã gồm ưu đãi trực tiếp trên
            sản phẩm. Tiền nhập hàng chỉ tính vào giá vốn khi giao hàng.
          </p>
          <p>
            Đây là báo cáo quản trị, không thay báo cáo kế toán hoặc thuế. Đối soát thêm hoặc đảo chi phí có thể đổi kết
            quả của kỳ cũ.
          </p>
        </div>
      </details>
    </div>
  );
};
