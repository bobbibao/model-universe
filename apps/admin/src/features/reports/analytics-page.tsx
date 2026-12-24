import {
  BarChartCard,
  DonutChartCard,
  formatCompactVnd,
  FormPageSection,
  LineChartCard,
  ListPage,
  Money,
  Select,
} from '@mu/ui';
import { useState } from 'react';
import { Link, type LoaderFunctionArgs, useLoaderData, useSearchParams } from 'react-router';
import { bodyOf } from '../../lib/api-answer';
import { shopApi } from '../../lib/shop-api';
import { STATUS_LABELS } from '../orders/order';
import { countText } from './report';

const MONTHS = [6, 12, 24] as const;
const DEFAULT_MONTHS = 12;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const asked = Number(new URL(request.url).searchParams.get('months'));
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

export const Page = () => {
  const { months, monthly, products, customers, distributions } = useLoaderData<typeof loader>();
  const [, setSearch] = useSearchParams();
  const [measure, setMeasure] = useState<Measure>('revenueVnd');
  const { orderStatus, categoryShare, stockAvailability, userRoles } = distributions;
  return (
    <ListPage
      title="Thống kê và báo cáo"
      subtitle="Tính theo ngày đặt đơn. Doanh thu theo ngày giao có ở bảng điều hành."
      filters={
        <Select
          aria-label="Khoảng thời gian"
          className="w-44"
          value={String(months)}
          options={MONTHS.map((count) => ({ value: String(count), label: `${count} tháng gần đây` }))}
          onValueChange={(value) => {
            setSearch({ months: value });
          }}
        />
      }
    >
      <div className="space-y-6">
        <LineChartCard
          title={`${MEASURES[measure]} theo tháng`}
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
          categories={monthly.map(({ month }) => month.split('-').toReversed().join('/'))}
          seriesName={MEASURES[measure]}
          values={monthly.map((figures) => figures[measure])}
          formatValue={(value) => (isMoney(measure) ? formatCompactVnd(value) : countText(value))}
          height={300}
        />
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
          <FormPageSection title="Mô hình bán nhiều nhất" description="Từ trước đến nay">
            {products.length === 0 ? <p className="text-sm">Chưa bán mô hình nào.</p> : null}
            <ol className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
              {products.map(({ productId, name, quantity, revenueVnd }) => (
                <li key={productId} className="flex justify-between gap-4 py-2.5">
                  <Link to={`/products/${productId}`} className="wrap-anywhere hover:underline">
                    {name}
                  </Link>
                  <span className="shrink-0 text-right">
                    {quantity} chiếc · <Money amountVnd={revenueVnd} size="sm" />
                  </span>
                </li>
              ))}
            </ol>
          </FormPageSection>
          <FormPageSection title="Khách mua nhiều nhất" description="Từ trước đến nay">
            {customers.length === 0 ? <p className="text-sm">Chưa có khách mua hàng bằng tài khoản.</p> : null}
            <ol className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
              {customers.map(({ userId, name, email, orders, spentVnd }) => (
                <li key={userId} className="flex justify-between gap-4 py-2.5">
                  <span className="min-w-0 wrap-anywhere">
                    {name}
                    <span className="block text-xs text-muted dark:text-bodydark">{email}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    {orders} đơn · <Money amountVnd={spentVnd} size="sm" />
                  </span>
                </li>
              ))}
            </ol>
          </FormPageSection>
          <DonutChartCard
            title="Đơn hàng theo trạng thái"
            labels={orderStatus.map(({ label }) => ORDER_LABELS[label] ?? label)}
            values={orderStatus.map(({ value }) => value)}
            height={260}
          />
          <DonutChartCard
            title="Còn hàng và hết hàng"
            labels={['Còn hàng', 'Hết hàng']}
            values={[stockAvailability.inStock, stockAvailability.outOfStock]}
            height={260}
          />
          <BarChartCard
            title="Sản phẩm theo nhóm"
            isHorizontal
            categories={categoryShare.map(({ label }) => label)}
            seriesName="Sản phẩm"
            values={categoryShare.map(({ value }) => value)}
            formatValue={countText}
            height={Math.max(200, categoryShare.length * 40)}
          />
          <BarChartCard
            title="Tài khoản theo vai trò"
            isHorizontal
            categories={userRoles.map(({ label }) => ROLE_LABELS[label] ?? label)}
            seriesName="Tài khoản"
            values={userRoles.map(({ value }) => value)}
            formatValue={countText}
            height={200}
          />
        </div>
      </div>
    </ListPage>
  );
};
