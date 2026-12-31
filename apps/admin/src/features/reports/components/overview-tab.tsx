import { BarChartCard, cn, FormPageSection, Money, SeriesChartCard } from '@mu/ui';
import { Link, useSearchParams } from 'react-router';
import { readCustomers } from '../utils/customer-insights';
import { insightsOf, type IMoneyStep, moneySteps } from '../utils/insights';
import { countText } from '../utils/report';
import {
  conversionOf,
  customersBySegment,
  type CustomerStatistics,
  funnelOf,
  named,
  percentText,
  type PlacedOrders,
  pointText,
  type ProductStatistics,
  shareOf,
  sourceText,
} from '../utils/statistics';
import { HourMap } from './hour-map';
import { Figures, type IFigure, Insights, Pair, Ranking, Section, SliceList } from './statistics-parts';
import { Trend } from './trend';

const MAX_BEST_SELLERS = 5;

const figuresOf = ({ current, previous }: PlacedOrders): readonly IFigure[] => {
  const cancelledShare = ({ cancelledOrders, createdOrders }: PlacedOrders['current']) =>
    shareOf(cancelledOrders, createdOrders);
  const conversion = conversionOf(current);
  return [
    {
      ...{ label: 'Tiền hàng đã đặt', now: current.netSalesVnd, before: previous.netSalesVnd, unit: 'money' },
      ...{ detail: 'Sau giảm giá, chưa gồm phí giao và đơn hủy', isLead: true },
    },
    {
      ...{ label: 'Đơn đặt', now: current.orders, before: previous.orders },
      detail: `${countText(current.units)} sản phẩm · ${countText(current.buyers)} người mua`,
    },
    {
      ...{ label: 'Đơn đã giao', now: current.deliveredOrders, before: previous.deliveredOrders },
      detail: `${countText(current.deliveredUnits)} sản phẩm, tính theo ngày giao`,
    },
    {
      ...{ label: 'Giá trị đơn trung bình', now: current.aovVnd, before: previous.aovVnd, unit: 'money' },
      detail: `Giảm giá ${percentText(shareOf(current.discountVnd, current.grossSalesVnd))} tiền hàng`,
    },
    {
      ...{ label: 'Khách mua', now: current.buyers, before: previous.buyers },
      detail: `${countText(current.buyers - current.returningBuyers)} mới · ${countText(current.returningBuyers)} quay lại`,
    },
    {
      ...{ label: 'Tài khoản mới', now: current.newCustomers, before: previous.newCustomers },
      detail: `${countText(current.reviews)} đánh giá mới`,
    },
    {
      ...{ label: 'Tỉ lệ hủy', now: cancelledShare(current), before: cancelledShare(previous), unit: 'percent' },
      ...{ detail: `${current.cancelledOrders}/${current.createdOrders} đơn đã tạo`, isLowerBetter: true },
    },
    {
      ...{ label: 'Chuyển đổi', now: conversion, before: conversionOf(previous), unit: 'percent' },
      detail:
        conversion === null
          ? `Chưa đủ số liệu lượt ghé (${countText(current.visitors)} lượt)`
          : `${countText(current.visitors)} lượt ghé cửa hàng`,
    },
  ];
};

/** The rates that say most about a shop, each out of 100. */
const Health = ({ orders: { current }, products: { profit }, customers }: IOverviewTabProps) => {
  const { buyers, repeatBuyers } = readCustomers(customers.customers);
  const rates = [
    { label: 'Chuyển đổi', hint: 'Đơn trên lượt ghé', percent: conversionOf(current) },
    {
      label: 'Biên lãi gộp',
      hint: 'Theo giá vốn từng lô hàng',
      percent: shareOf(profit.grossProfitVnd, profit.netSalesVnd),
    },
    {
      label: 'Khách quay lại',
      hint: 'Trong số khách đã mua',
      percent: shareOf(current.returningBuyers, current.buyers),
    },
    { label: 'Mua từ 2 đơn', hint: 'Trên mọi khách đã mua', percent: shareOf(repeatBuyers.length, buyers.length) },
    { label: 'Giảm giá', hint: 'Trên giá niêm yết', percent: shareOf(current.discountVnd, current.grossSalesVnd) },
    { label: 'Đơn hủy', hint: 'Càng thấp càng tốt', percent: shareOf(current.cancelledOrders, current.createdOrders) },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {rates.map(({ label, hint, percent }) => (
        <div
          key={label}
          className="rounded-card border border-ivory-line bg-surface p-4 dark:border-strokedark dark:bg-boxdark"
        >
          <dt className="text-xs text-muted dark:text-bodydark">{label}</dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums">{percentText(percent)}</dd>
          <dd aria-hidden="true" className="mt-2 h-1.5 rounded-full bg-fill dark:bg-boxdark-2">
            <div
              className="h-full rounded-full bg-brand dark:bg-brand-glow"
              style={{ width: `${Math.min(100, Math.max(0, percent ?? 0))}%` }}
            />
          </dd>
          <dd className="mt-2 text-xs text-muted dark:text-bodydark">{hint}</dd>
        </div>
      ))}
    </dl>
  );
};

const MoneySteps = ({ steps }: { readonly steps: readonly IMoneyStep[] }) => (
  <FormPageSection
    title="Từ giá niêm yết đến lãi gộp"
    description="Ước tính theo giá vốn từng lô hàng"
    className="p-4 sm:p-5"
  >
    <ul className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
      {steps.map(({ label, amountVnd, kind }) => (
        <li key={label} className={cn('flex justify-between gap-4 py-2', kind === 'result' && 'font-semibold')}>
          <span className="min-w-0 wrap-anywhere">{label}</span>
          <span className="shrink-0 tabular-nums">
            {kind === 'minus' ? '− ' : null}
            <Money amountVnd={amountVnd} size="sm" />
          </span>
        </li>
      ))}
    </ul>
  </FormPageSection>
);

const Funnel = ({ report }: { readonly report: PlacedOrders }) => {
  const steps = funnelOf(report);
  return (
    <BarChartCard
      title="Phễu mua hàng"
      subtitle="Đơn đã giao tính theo ngày giao, có thể gồm đơn đặt trước kỳ này."
      isHorizontal
      categories={steps.map(({ label }) => label)}
      seriesName="Số lượng"
      values={steps.map(({ count }) => count)}
      formatValue={countText}
      height={290}
    />
  );
};

const TabLink = ({ tab, children }: { readonly tab: string; readonly children: string }) => {
  const [search] = useSearchParams();
  const next = new URLSearchParams(search);
  next.set('tab', tab);
  return (
    <Link to={{ search: next.toString() }} className="mt-3 inline-block text-sm font-medium underline">
      {children}
    </Link>
  );
};

interface IOverviewTabProps {
  readonly orders: PlacedOrders;
  readonly products: ProductStatistics;
  readonly customers: CustomerStatistics;
}

/** How the shop does at a glance; every other tab goes deeper into one part of it. */
export const OverviewTab = (reports: IOverviewTabProps) => {
  const { orders, products, customers } = reports;
  const { series } = orders;
  return (
    <div className="space-y-6">
      <Insights label="Điểm nhanh" insights={insightsOf(reports)} />
      <Section title="Chỉ số chính" note="So với kỳ trước">
        <Figures figures={figuresOf(orders)} />
      </Section>
      <Section title="Sức khỏe cửa hàng" note="Các tỉ lệ quan trọng nhất trong kỳ">
        <Health {...reports} />
      </Section>
      <Section title="Xu hướng">
        <Pair isWideFirst>
          <Trend report={orders} measure="netSalesVnd" />
          <Funnel report={orders} />
        </Pair>
        <SeriesChartCard
          title="Đơn đặt và lượt ghé"
          subtitle="Lượt ghé theo trục bên phải"
          categories={series.map(({ key }) => pointText(key))}
          series={[
            { name: 'Đơn đặt', type: 'bar', values: series.map((point) => point.orders) },
            { name: 'Lượt ghé', type: 'line', isOnRight: true, values: series.map((point) => point.visitors) },
          ]}
          formatValue={countText}
        />
      </Section>
      <Section title="Tiền đi đâu" note="Từ giá niêm yết đến phần cửa hàng giữ lại">
        <Pair>
          <MoneySteps steps={moneySteps(orders, products)} />
          <SliceList title="Tiền hàng theo nhóm" slices={named(products.categories)} unit="chiếc" isByAmount />
        </Pair>
      </Section>
      <Section title="Bán chạy và thời điểm">
        <Pair>
          <Ranking
            title="Mẫu bán chạy"
            emptyText="Chưa có đơn trong kỳ."
            items={products.bestSellers.slice(0, MAX_BEST_SELLERS)}
            itemKey={({ productId }) => productId}
            nameOf={({ productId, name }) => (
              <Link to={`/products/${productId}`} className="hover:underline">
                {name}
              </Link>
            )}
            detailOf={({ units, netSalesVnd }) => (
              <>
                {units} chiếc · <Money amountVnd={netSalesVnd} size="sm" />
              </>
            )}
            footer={<TabLink tab="products">Xem tất cả sản phẩm</TabLink>}
          />
          <HourMap report={orders} />
        </Pair>
      </Section>
      <Section title="Khách và nguồn">
        <Pair>
          <div>
            <SliceList
              title="Nhóm khách"
              description="Tiền là tổng đã chi từ trước đến nay"
              slices={customersBySegment(customers.customers).filter(({ count }) => count > 0)}
              unit="khách"
            />
            <TabLink tab="customers">Xem từng khách</TabLink>
          </div>
          <SliceList
            title="Nguồn khách đặt hàng"
            description="Theo đường dẫn khách bấm vào"
            slices={orders.operations.sources.map((slice) => ({ ...slice, label: sourceText(slice.label) }))}
            unit="đơn"
          />
        </Pair>
      </Section>
    </div>
  );
};
