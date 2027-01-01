import {
  Arrive,
  DonutChartCard,
  formatCompactVnd,
  FormPageSection,
  LineChartCard,
  Money,
  PillChoice,
  Select,
} from '@mu/ui';
import { useDeferredValue, useState } from 'react';
import { Link } from 'react-router';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { STATUS_LABELS } from '../../orders/utils/order';
import { countText } from '../utils/report';
import { BarRows, Pair, Ranking } from './statistics-parts';

const MONTHS = [6, 12, 24] as const;
const DEFAULT_MONTHS = 12;

export const loadMonths = async (search: URLSearchParams) => {
  const asked = Number(search.get('months'));
  const months = MONTHS.find((count) => count === asked) ?? DEFAULT_MONTHS;
  const [monthly, products, customers, distributions] = await Promise.all([
    shopApi.GET('/api/v1/admin/reports/monthly', { params: { query: { months } } }).then(bodyOf),
    shopApi.GET('/api/v1/admin/reports/best-products').then(bodyOf),
    shopApi.GET('/api/v1/admin/reports/best-customers').then(bodyOf),
    shopApi.GET('/api/v1/admin/reports/distributions').then(bodyOf),
  ]);
  return { months, monthly, products, customers, distributions };
};

const MEASURES = {
  revenueVnd: 'Giá trị đơn đặt',
  orders: 'Số đơn đặt',
  discountVnd: 'Giảm giá',
  newCustomers: 'Khách mới',
  importCostVnd: 'Tiền nhập hàng',
} as const;
type Measure = keyof typeof MEASURES;
const isMoney = (measure: Measure): boolean => measure.endsWith('Vnd');

const ROLE_LABELS: Readonly<Record<string, string>> = {
  USER: 'Khách hàng',
  STAFF: 'Nhân viên',
  ADMIN: 'Quản trị viên',
};
const ORDER_LABELS: Readonly<Record<string, string>> = STATUS_LABELS;

interface ICountBarsProps {
  readonly title: string;
  readonly counts: readonly { readonly label: string; readonly value: number }[];
}

const CountBars = ({ title, counts }: ICountBarsProps) => {
  const most = Math.max(1, ...counts.map(({ value }) => value));
  return (
    <FormPageSection look="mist" title={title}>
      <BarRows
        bars={counts.map(({ label, value }) => ({
          ...{ label, length: (value / most) * 100, value: countText(value), isLead: value === most },
        }))}
      />
    </FormPageSection>
  );
};

type IMonthsTabProps = Awaited<ReturnType<typeof loadMonths>> & { readonly onMonthsChange: (months: string) => void };

/** The last months side by side, and what counts since the shop opened. */
export const MonthsTab = ({ months, monthly, products, customers, distributions, onMonthsChange }: IMonthsTabProps) => {
  const [picked, setPicked] = useState<Measure>('revenueVnd');
  // The choice answers first, and the chart is drawn right after it.
  const measure = useDeferredValue(picked);
  const { orderStatus, categoryShare, stockAvailability, userRoles } = distributions;
  return (
    <div className="space-y-4">
      <Arrive className="grid min-w-0">
        {' '}
        <LineChartCard
          title={`${MEASURES[measure]} theo tháng`}
          headerAction={
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Select
                aria-label="Khoảng thời gian"
                className="w-40"
                value={String(months)}
                options={MONTHS.map((count) => ({ value: String(count), label: `${count} tháng gần đây` }))}
                onValueChange={onMonthsChange}
              />
              <PillChoice
                isFramed
                label="Chỉ số của biểu đồ"
                options={(Object.keys(MEASURES) as Measure[]).map((value) => ({
                  ...{ value, label: MEASURES[value], isPressed: value === picked },
                }))}
                onPick={setPicked}
              />
            </div>
          }
          categories={monthly.map(({ month }) => month.split('-').toReversed().join('/'))}
          seriesName={MEASURES[measure]}
          values={monthly.map((figures) => figures[measure])}
          formatValue={(value) => (isMoney(measure) ? formatCompactVnd(value) : countText(value))}
          height={280}
        />
      </Arrive>
      <Pair>
        <Ranking
          title="Mô hình bán nhiều nhất"
          description="Từ trước đến nay"
          emptyText="Chưa bán mô hình nào."
          items={products}
          itemKey={({ productId }) => productId}
          nameOf={({ productId, name }) => (
            <Link
              to={`/products/${productId}`}
              className="inline-flex items-center wrap-anywhere hover:underline max-sm:min-h-11"
            >
              {name}
            </Link>
          )}
          detailOf={({ quantity, revenueVnd }) => (
            <>
              {quantity} chiếc · <Money amountVnd={revenueVnd} size="sm" />
            </>
          )}
        />
        <Ranking
          title="Khách mua nhiều nhất"
          description="Từ trước đến nay"
          emptyText="Chưa có khách mua hàng bằng tài khoản."
          items={customers}
          itemKey={({ userId }) => userId}
          nameOf={({ name, email }) => (
            <>
              {name}
              <span className="block text-xs font-normal text-mist-muted">{email}</span>
            </>
          )}
          detailOf={({ orders, spentVnd }) => (
            <>
              {orders} đơn · <Money amountVnd={spentVnd} size="sm" />
            </>
          )}
        />
      </Pair>
      <Pair>
        <DonutChartCard
          title="Đơn hàng theo trạng thái"
          labels={orderStatus.map(({ label }) => ORDER_LABELS[label] ?? label)}
          values={orderStatus.map(({ value }) => value)}
          height={280}
        />
        <CountBars title="Sản phẩm theo nhóm" counts={categoryShare} />
      </Pair>
      <Pair>
        <DonutChartCard
          title="Còn hàng và hết hàng"
          labels={['Còn hàng', 'Hết hàng']}
          values={[stockAvailability.inStock, stockAvailability.outOfStock]}
          height={240}
        />
        <CountBars
          title="Tài khoản theo vai trò"
          counts={userRoles.map(({ label, value }) => ({ label: ROLE_LABELS[label] ?? label, value }))}
        />
      </Pair>
    </div>
  );
};
