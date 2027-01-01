import { Arrive, arrivingRow, cn, FormPageSection, Icon, Money, SeriesChartCard } from '@mu/ui';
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
import { BarRows, type IFigure, Insights, LeadFigures, Pair, Ranking, SliceList } from './statistics-parts';
import { Trend } from './trend';

const MAX_BEST_SELLERS = 5;

const leadOf = ({ current, previous }: PlacedOrders): Omit<Parameters<typeof LeadFigures>[0], 'others'> => ({
  lead: {
    ...{ label: 'Tiền hàng đã đặt', now: current.netSalesVnd, before: previous.netSalesVnd, unit: 'money' },
    detail: 'Sau giảm giá, chưa gồm phí giao và đơn hủy',
  },
  parts: [
    {
      ...{ label: 'Đơn đã giao', value: countText(current.deliveredOrders) },
      detail: `Kỳ trước ${countText(previous.deliveredOrders)}`,
    },
    {
      ...{ label: 'Sản phẩm đã giao', value: countText(current.deliveredUnits) },
      detail: 'Theo ngày giao',
    },
    {
      ...{ label: 'Giảm giá', value: percentText(shareOf(current.discountVnd, current.grossSalesVnd)) },
      detail: 'Trên tiền hàng',
    },
  ],
});

const figuresOf = ({ current, previous }: PlacedOrders): readonly IFigure[] => {
  const cancelledShare = ({ cancelledOrders, createdOrders }: PlacedOrders['current']) =>
    shareOf(cancelledOrders, createdOrders);
  const conversion = conversionOf(current);
  return [
    {
      ...{ label: 'Đơn đặt', now: current.orders, before: previous.orders },
      detail: `${countText(current.units)} sản phẩm · ${countText(current.buyers)} người mua`,
    },
    {
      ...{ label: 'Giá trị đơn trung bình', now: current.aovVnd, before: previous.aovVnd, unit: 'money' },
      detail: 'Tiền hàng đã đặt chia số đơn',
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
    <FormPageSection look="mist" title="Sức khỏe cửa hàng" description="Các tỉ lệ quan trọng nhất trong kỳ">
      <BarRows
        bars={rates.map(({ label, hint, percent }, index) => ({
          ...{ label, hint, length: percent ?? 0, value: percentText(percent), isLead: index === 0 },
        }))}
      />
    </FormPageSection>
  );
};

const MoneySteps = ({ steps }: { readonly steps: readonly IMoneyStep[] }) => (
  <FormPageSection look="mist" title="Từ giá niêm yết đến lãi gộp" description="Ước tính theo giá vốn từng lô hàng">
    <ul className="flex grow flex-col text-sm">
      {steps.map(({ label, amountVnd, kind }, index) => (
        <li
          key={label}
          style={arrivingRow(index).style}
          className={cn(
            'flex max-h-20 grow items-center justify-between gap-4 py-2.5',
            arrivingRow(index).className,
            kind === 'result'
              ? '-mx-3 rounded-2xl bg-mist-deep px-3 font-semibold'
              : 'border-mist-line text-mist-muted not-first:border-t',
          )}
        >
          <span className="min-w-0 wrap-anywhere">{label}</span>
          <span className="shrink-0 whitespace-nowrap tabular-nums">
            {kind === 'minus' ? '− ' : null}
            <Money amountVnd={amountVnd} size="sm" className="text-current dark:text-current" />
          </span>
        </li>
      ))}
    </ul>
  </FormPageSection>
);

const Funnel = ({ report }: { readonly report: PlacedOrders }) => {
  const steps = funnelOf(report);
  const most = Math.max(1, ...steps.map(({ count }) => count));
  return (
    <FormPageSection
      look="mist"
      title="Phễu mua hàng"
      description="Đơn đã giao tính theo ngày giao, có thể gồm đơn đặt trước kỳ này."
    >
      <BarRows
        bars={steps.map(({ label, count }) => ({
          ...{ label, length: (count / most) * 100, value: countText(count), isLead: count === most },
        }))}
      />
    </FormPageSection>
  );
};

const TabLink = ({ tab, children }: { readonly tab: string; readonly children: string }) => {
  const [search] = useSearchParams();
  const next = new URLSearchParams(search);
  next.set('tab', tab);
  return (
    <Link
      to={{ search: next.toString() }}
      className="group/more inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-medium text-brand hover:underline"
    >
      {children}
      <Icon
        name="arrow"
        size={15}
        className="transition-transform duration-250 ease-mu group-hover/more:translate-x-1"
      />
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
    <div className="space-y-4">
      <LeadFigures {...leadOf(orders)} others={figuresOf(orders)} />
      <Pair isWideFirst>
        <Trend report={orders} measure="netSalesVnd" />
        <Insights title="Điểm nhanh" insights={insightsOf(reports)} />
      </Pair>
      <Pair>
        <Health {...reports} />
        <Funnel report={orders} />
      </Pair>
      <Pair isWideFirst>
        <SeriesChartCard
          title="Đơn đặt và lượt ghé"
          subtitle="Lượt ghé theo trục bên phải"
          categories={series.map(({ key }) => pointText(key))}
          series={[
            { name: 'Đơn đặt', type: 'bar', values: series.map((point) => point.orders) },
            { name: 'Lượt ghé', type: 'line', isOnRight: true, values: series.map((point) => point.visitors) },
          ]}
          formatValue={countText}
          isFilling
        />
        <SliceList
          title="Nguồn khách đặt hàng"
          description="Theo đường dẫn khách bấm vào"
          slices={orders.operations.sources.map((slice) => ({ ...slice, label: sourceText(slice.label) }))}
          unit="đơn"
        />
      </Pair>
      <Pair>
        <MoneySteps steps={moneySteps(orders, products)} />
        <SliceList title="Tiền hàng theo nhóm" slices={named(products.categories)} unit="chiếc" isByAmount />
      </Pair>
      <Arrive className="grid min-w-0">
        <HourMap report={orders} />
      </Arrive>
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
        <SliceList
          title="Nhóm khách"
          description="Tiền là tổng đã chi từ trước đến nay"
          slices={customersBySegment(customers.customers).filter(({ count }) => count > 0)}
          unit="khách"
          footer={<TabLink tab="customers">Xem từng khách</TabLink>}
        />
      </Pair>
    </div>
  );
};
