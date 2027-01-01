import {
  Arrive,
  Button,
  DonutChartCard,
  formatCompactVnd,
  formatDate,
  FormPageSection,
  formatVnd,
  Icon,
  IconSwap,
  Money,
  PillChoice,
} from '@mu/ui';
import { type ReactNode, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Figure } from './figure';
import { ProfitStatement } from './profit-statement';
import { downloadCsv } from '../../../lib/utils/csv';
import { CATEGORY_LABELS } from '../../finance/utils/cost';
import { benefitsOf, type BusinessReport, countText } from '../utils/report';
import { reportRows } from '../utils/report-file';

const UNKNOWN = 'Chưa đủ dữ liệu';

const Amounts = ({ rows }: { readonly rows: ReturnType<typeof benefitsOf> }) => (
  <dl className="text-sm tabular-nums">
    {rows.map(({ label, amountVnd, isTotal }) => (
      <div
        key={label}
        className={`flex items-baseline justify-between gap-4 ${isTotal ? '-mx-3 mt-1 rounded-xl bg-mist-deep px-3 py-2.5 font-semibold text-mist-ink' : 'border-mist-line py-2.5 text-mist-muted not-first:border-t'}`}
      >
        <dt>{label}</dt>
        <dd className="shrink-0 text-right">
          <Figure skeletonClassName="ml-auto w-full">
            {amountVnd === null ? (
              UNKNOWN
            ) : (
              <Money amountVnd={amountVnd} size={isTotal ? 'lg' : 'md'} className="text-current dark:text-current" />
            )}
          </Figure>
        </dd>
      </div>
    ))}
  </dl>
);

const Note = ({ children }: { readonly children: ReactNode }) => (
  <p className="text-xs leading-relaxed text-mist-muted">{children}</p>
);

/** The bars compare; the figure at the end of each says how much. */
const BestSellers = ({ report: { current } }: { readonly report: BusinessReport }) => {
  const [isByAmount, setIsByAmount] = useState(false);
  const products = isByAmount ? current.topProductsByRevenue : current.topProducts;
  const valueOf = ({ quantity, merchandiseVnd }: (typeof products)[number]) => (isByAmount ? merchandiseVnd : quantity);
  const highest = Math.max(1, ...products.map(valueOf));
  return (
    <FormPageSection
      look="mist"
      title="Mô hình bán chạy"
      description="Hàng đã giao trong kỳ. Tiền hàng tính trước mã ưu đãi và hoàn tiền."
      actions={
        <PillChoice
          isFramed
          label="Xếp hạng theo"
          options={[
            { value: 'quantity', label: 'Số lượng', isPressed: !isByAmount },
            { value: 'amount', label: 'Tiền hàng', isPressed: isByAmount },
          ]}
          onPick={(value) => {
            setIsByAmount(value === 'amount');
          }}
        />
      }
    >
      {products.length > 0 ? (
        <ol className="space-y-4">
          {products.map((product, index) => (
            <li key={product.productId}>
              <div className="flex items-baseline justify-between gap-4 text-sm font-medium">
                <span className="min-w-0 truncate" title={product.name}>
                  {product.name}
                </span>
                <Figure className="min-w-8 shrink-0 text-right font-semibold tabular-nums">
                  {isByAmount ? formatCompactVnd(product.merchandiseVnd) : countText(product.quantity)}
                </Figure>
              </div>
              <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-mist-line/70">
                <div
                  className={`h-full origin-left animate-grow-x rounded-full transition-[width] duration-500 ease-mu [animation-play-state:paused] group-data-[seen=true]/arrive:[animation-play-state:running] ${index === 0 ? 'bg-mist-ink' : 'bg-mist-steel'}`}
                  style={{
                    width: `${(valueOf(product) / highest) * 100}%`,
                    animationDelay: `${180 + index * 55}ms`,
                  }}
                />
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="py-8 text-center text-sm text-mist-muted">Chưa giao hàng nào trong kỳ</p>
      )}
    </FormPageSection>
  );
};

/** One for each kind of cost: the class of its dot and the color of its slice. */
const SLICES = [
  ['bg-mist-ink', 'var(--color-mist-ink)'],
  ['bg-mist-steel', 'var(--color-mist-steel)'],
  ['bg-mist-haze', 'var(--color-mist-haze)'],
  ['bg-mist-good-ink', 'var(--color-mist-good-ink)'],
  ['bg-gold', 'var(--color-gold)'],
  ['bg-mist-line', 'var(--color-mist-line)'],
  ['bg-mist-good', 'var(--color-mist-good)'],
] as const;
const Expenses = ({ report: { current } }: { readonly report: BusinessReport }) => {
  // Reversals can leave a group below zero, which no slice can show; the list below says so in words.
  const groups = current.expenseGroups
    .filter(({ amountVnd }) => amountVnd > 0)
    .toSorted((one, other) => other.amountVnd - one.amountVnd)
    .map((group, index) => ({ ...group, slice: SLICES[index % SLICES.length] ?? SLICES[0] }));
  const reversed = current.expenseGroups.filter(({ amountVnd }) => amountVnd < 0);
  const shownVnd = groups.reduce((sum, { amountVnd }) => sum + amountVnd, 0);
  return (
    <DonutChartCard
      look="mist"
      title="Cơ cấu chi phí"
      subtitle={`Tổng ${formatVnd(current.expenseVnd)}, đã bù trừ các khoản đảo`}
      labels={groups.map(({ category }) => CATEGORY_LABELS[category])}
      values={groups.map(({ amountVnd }) => amountVnd)}
      colors={groups.map(({ slice }) => slice[1])}
      formatValue={formatVnd}
      height={250}
      emptyLabel="Chưa ghi nhận chi phí nào trong kỳ"
      center={
        <Figure>
          <span className="block text-xl font-semibold tracking-tight text-mist-ink tabular-nums">
            {formatCompactVnd(current.expenseVnd)}
          </span>
          <span className="text-xs text-mist-muted">Tổng chi phí</span>
        </Figure>
      }
    >
      <ul className="mt-4 text-sm text-mist-ink">
        {groups.map(({ category, amountVnd, slice }) => (
          <li key={category} className="flex items-center gap-3 border-mist-line py-2.5 not-first:border-t">
            <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${slice[0]}`} />
            <span className="min-w-0 flex-1">{CATEGORY_LABELS[category]}</span>
            <span className="text-mist-muted tabular-nums">{formatVnd(amountVnd)}</span>
            <Figure className="w-14 text-right font-semibold tabular-nums">
              {((amountVnd / shownVnd) * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%
            </Figure>
          </li>
        ))}
        {reversed.map(({ category, amountVnd }) => (
          <li key={category} className="flex items-center gap-3 border-t border-mist-line py-2.5">
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full border border-mist-muted" />
            <span className="min-w-0 flex-1">{CATEGORY_LABELS[category]}, khoản đảo</span>
            <span className="tabular-nums">{formatVnd(amountVnd)}</span>
          </li>
        ))}
      </ul>
    </DonutChartCard>
  );
};

const Stock = ({ stock }: Pick<BusinessReport, 'stock'>) => (
  <FormPageSection
    look="mist"
    title="Vốn trong kho hiện tại"
    actions={
      <Button asChild size="sm" variant="mist" className="bg-mist-bright">
        <Link to="/products/report">
          Mở báo cáo kho
          <Icon name="arrow" size={15} className="-rotate-45" />
        </Link>
      </Button>
    }
  >
    <dl className="grid grid-cols-2 gap-5 text-sm [&>div+div]:border-l [&>div+div]:border-mist-line [&>div+div]:pl-5">
      <div>
        <dt className="text-mist-muted">Sản phẩm trong kho</dt>
        <dd className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">{stock.units}</dd>
      </div>
      <div>
        <dt className="text-mist-muted">Giá trị tham chiếu</dt>
        <dd className="mt-1">
          <Money
            amountVnd={stock.referenceValueVnd}
            className="text-2xl font-semibold tracking-tight text-mist-ink dark:text-mist-ink"
          />
        </dd>
      </div>
    </dl>
    <Note>
      {stock.uncostedUnits} sản phẩm thiếu giá vốn · {stock.undatedUnits} sản phẩm chưa có ngày nhập. Số tồn là lúc này,
      không phải cuối kỳ đã chọn.
    </Note>
    {stock.aging.length > 0 ? (
      <div className="text-sm">
        <h3 className="mb-1 font-semibold">Hơn 90 ngày chưa nhập thêm</h3>
        <ul>
          {stock.aging.map(({ id, name, stock: units, lastReceivedAt }) => (
            <li key={id} className="flex justify-between gap-4 border-mist-line py-2 not-first:border-t">
              <Link to={`/products/${id}`} className="wrap-anywhere hover:underline">
                {name}
              </Link>
              <span className="shrink-0 text-mist-muted">
                {units} chiếc · {formatDate(lastReceivedAt)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    ) : null}
  </FormPageSection>
);

const CONFIRMED_MS = 1800;

/** Downloads the figures on the screen, and shows for a moment that it did. */
export const ReportDownload = ({ report }: { readonly report: BusinessReport }) => {
  const [isDone, setIsDone] = useState(false);
  useEffect(() => {
    if (!isDone) return;
    const timer = setTimeout(() => {
      setIsDone(false);
    }, CONFIRMED_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [isDone]);
  return (
    <Button
      size="sm"
      variant="mist"
      className={isDone ? 'animate-confirm' : undefined}
      leadingIcon={<IconSwap name="download" swappedName="check" isSwapped={isDone} size={16} />}
      onClick={() => {
        downloadCsv(`bao-cao-kinh-doanh_${report.from}_${report.to}.csv`, reportRows(report));
        setIsDone(true);
      }}
    >
      Tải báo cáo (CSV)
    </Button>
  );
};

/** Where the money of a period went. Every figure comes from the server; what nobody can know yet says so. */
export const BusinessResults = ({ report }: { readonly report: BusinessReport }) => {
  const { current } = report;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Arrive className="grid min-w-0">
          <ProfitStatement report={report} look="mist" />
        </Arrive>
        <Arrive order={1} className="grid min-w-0">
          <Expenses report={report} />
        </Arrive>
        <Arrive className="grid min-w-0">
          <FormPageSection look="mist" title="Ưu đãi đã dùng" description="Theo đơn đã giao">
            <Amounts rows={benefitsOf(current)} />
            <Note>
              {current.quality.missingListUnits > 0
                ? `${current.quality.missingListUnits} sản phẩm thiếu giá gốc lúc bán nên chưa tính được tổng ưu đãi. `
                : ''}
              Cửa hàng chịu {formatVnd(current.promotions.confirmedShopFundedVnd)} theo các đơn có ghi nguồn ưu đãi.
            </Note>
          </FormPageSection>
        </Arrive>
        <div className="flex min-w-0 flex-col gap-4">
          <Arrive order={1}>
            <BestSellers report={report} />
          </Arrive>
          <Arrive order={2} className="grid flex-1">
            <Stock stock={report.stock} />
          </Arrive>
        </div>
      </div>
      <details className="opens-softly-inside group/method rounded-mist bg-mist-card px-5 text-sm text-mist-ink sm:px-6">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2.5 rounded-xl text-base font-semibold [&::-webkit-details-marker]:hidden">
          <Icon name="calculator" size={18} />
          Cách tính
          <Icon
            name="chevron-down"
            size={18}
            className="ml-auto transition-transform duration-200 ease-mu group-open/method:rotate-180"
          />
        </summary>
        <div className="max-w-[75ch] space-y-2 pb-5 leading-relaxed text-mist-muted">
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
