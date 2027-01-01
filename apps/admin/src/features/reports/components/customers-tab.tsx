import { Arrive, formatDate, FormPageSection, formatVnd, Money, SeriesChartCard } from '@mu/ui';
import { type CustomerInsights, readCustomers } from '../utils/customer-insights';
import type { IInsight } from '../utils/insights';
import { countText, dayText } from '../utils/report';
import {
  type Customer,
  customersBySegment,
  type CustomerStatistics,
  percentText,
  type PlacedOrders,
  pointText,
  shareOf,
} from '../utils/statistics';
import { tierText } from '../../pricing/utils/price';
import { CustomerDirectory } from './customer-directory';
import {
  Figures,
  FigureTable,
  type IFigure,
  type IFigureColumn,
  Insights,
  Pair,
  PersonLink,
  Ranking,
  Section,
  SliceList,
} from './statistics-parts';

const MAX_INTERESTED = 20;
const MAX_SLIPPING = 15;
const MAX_RANKED = 10;

const decimalText = (value: number | null): string =>
  value === null ? '—' : value.toLocaleString('vi-VN', { maximumFractionDigits: 1 });

const periodFigures = ({ current, previous }: PlacedOrders): readonly IFigure[] => [
  { label: 'Khách mua', now: current.buyers, before: previous.buyers },
  {
    ...{ label: 'Khách mới mua', now: current.buyers - current.returningBuyers },
    before: previous.buyers - previous.returningBuyers,
  },
  {
    ...{ label: 'Khách quay lại', now: current.returningBuyers, before: previous.returningBuyers },
    detail: `${percentText(shareOf(current.returningBuyers, current.buyers))} khách mua`,
  },
  { label: 'Tài khoản mới', now: current.newCustomers, before: previous.newCustomers },
];

const allTimeFigures = (count: number, insights: CustomerInsights): readonly IFigure[] => {
  const { buyers, repeatBuyers, activeCount, ordersPerBuyer, spentPerBuyerVnd, daysBetweenOrders } = insights;
  return [
    {
      label: 'Tài khoản khách',
      now: count,
      detail: `${countText(activeCount)} khách hoạt động trong kỳ`,
      isLead: true,
    },
    {
      ...{ label: 'Đã từng mua', now: buyers.length },
      detail: `${percentText(shareOf(buyers.length, count))} số tài khoản`,
    },
    {
      ...{ label: 'Mua từ 2 đơn', now: shareOf(repeatBuyers.length, buyers.length), unit: 'percent' },
      detail: `${countText(repeatBuyers.length)} khách · trung bình ${decimalText(ordersPerBuyer)} đơn một khách`,
    },
    {
      ...{ label: 'Mỗi khách đã chi', now: spentPerBuyerVnd, unit: 'money' },
      detail:
        daysBetweenOrders === null ? 'Chưa có khách mua lại' : `Mua lại sau ${decimalText(daysBetweenOrders)} ngày`,
    },
  ];
};

/** Whom to write to, the most pressing first. */
const worksOf = (insights: CustomerInsights, { customers, checkouts }: CustomerStatistics): readonly IInsight[] => {
  const { interested, slipping, buyers, daysToFirstOrder, pointsHeld } = insights;
  const neverBought = customers.length - buyers.length;
  const works: readonly (IInsight | false)[] = [
    checkouts.abandoned.length > 0 && {
      tone: 'warning',
      title: `${countText(checkouts.abandoned.length)} khách bỏ dở thanh toán`,
      text: 'Nhắn lại cho họ, danh sách ở bên dưới.',
    },
    interested.length > 0 && {
      tone: 'warning',
      title: `${countText(interested.length)} khách quan tâm, chưa mua`,
      text: 'Đã xem, thêm giỏ hoặc yêu thích. Nên nhắn tư vấn hoặc gửi mã ưu đãi.',
    },
    slipping.length > 0 && {
      tone: 'warning',
      title: `${countText(slipping.length)} khách có nguy cơ rời`,
      text: `Hơn 90 ngày chưa mua lại, đã chi ${formatVnd(slipping.reduce((sum, { spentVnd }) => sum + spentVnd, 0))}.`,
    },
    neverBought > 0 && {
      tone: 'info',
      title: `${countText(neverBought)} tài khoản chưa từng mua`,
      text: `Khách thường mua đơn đầu sau ${decimalText(daysToFirstOrder)} ngày. Khách đang giữ ${countText(pointsHeld)} điểm.`,
    },
  ];
  return works.filter((work) => work !== false);
};

const PERSON: IFigureColumn<Customer> = {
  header: 'Khách',
  render: (customer) => (
    <>
      <PersonLink person={customer} />
      <span className="block text-xs font-normal text-mist-muted">{customer.phone ?? customer.email}</span>
    </>
  ),
};
const SPENT: IFigureColumn<Customer> = {
  header: 'Đã chi',
  render: ({ spentVnd }) => <Money amountVnd={spentVnd} size="sm" />,
};
const dateText = (at: string | null): string => (at === null ? '—' : formatDate(at));
const keyOf = ({ userId }: { readonly userId: number }): number => userId;

const PeopleToWrite = ({
  insights,
  report,
}: {
  readonly insights: CustomerInsights;
  readonly report: CustomerStatistics;
}) => {
  const { checkouts } = report;
  return (
    <Section title="Nên nhắn cho ai">
      <Arrive className="grid min-w-0">
        {' '}
        <FigureTable
          title="Khách quan tâm, chưa mua"
          description="Có xem, thêm giỏ hoặc yêu thích trong kỳ mà chưa đặt đơn nào"
          emptyText="Không có khách nào xem mà chưa mua."
          rows={insights.interested.slice(0, MAX_INTERESTED)}
          rowKey={keyOf}
          columns={[
            PERSON,
            { header: 'Mẫu để ý', isText: true, render: ({ interests }) => interests.join(', ') || '—' },
            { header: 'Lượt xem', render: ({ productViews }) => countText(productViews) },
            { header: 'Thêm giỏ', render: ({ cartAdds }) => countText(cartAdds) },
            { header: 'Yêu thích', render: ({ wishes }) => countText(wishes) },
            { header: 'Chờ hàng về', render: ({ restockAlerts }) => countText(restockAlerts) },
            {
              header: 'Đã mua trước đây',
              render: ({ orders }) => (orders === 0 ? 'Chưa' : `${countText(orders)} đơn`),
            },
            { header: 'Lần ghé cuối', render: ({ lastSeenAt }) => dateText(lastSeenAt) },
          ]}
        />
      </Arrive>
      <Pair>
        <FigureTable
          title="Khách có nguy cơ rời"
          description="Hơn 90 ngày chưa mua lại, chi nhiều nhất trước"
          emptyText="Chưa có khách nào quá 90 ngày chưa mua lại."
          rows={insights.slipping.slice(0, MAX_SLIPPING)}
          rowKey={keyOf}
          columns={[
            PERSON,
            { header: 'Đơn', render: ({ orders }) => countText(orders) },
            SPENT,
            { header: 'Đơn gần nhất', render: ({ lastOrderAt }) => dateText(lastOrderAt) },
          ]}
        />
        <FigureTable
          title="Thanh toán bỏ dở"
          description={`${checkouts.started} khách vào thanh toán, ${checkouts.completed} khách hoàn tất`}
          emptyText="Không có khách nào bỏ dở."
          rows={checkouts.abandoned}
          rowKey={keyOf}
          columns={[
            { header: 'Khách', render: (person) => <PersonLink person={person} /> },
            { header: 'Trong giỏ', isText: true, render: ({ items }) => items.join(', ') },
            { header: 'Giá trị', render: ({ totalVnd }) => <Money amountVnd={totalVnd} size="sm" /> },
            { header: 'Ngày', render: ({ createdAt }) => formatDate(createdAt) },
          ]}
        />
      </Pair>
    </Section>
  );
};

const WhoTheyAre = ({
  insights,
  report,
}: {
  readonly insights: CustomerInsights;
  readonly report: CustomerStatistics;
}) => (
  <Section title="Khách là ai và đến từ đâu">
    <Pair>
      <SliceList title="Khách theo tổng đã chi" slices={insights.spentBands} unit="khách" />
      <SliceList title="Số đơn mỗi khách" slices={insights.orderCounts} unit="khách" />
    </Pair>
    <Pair>
      <SliceList title="Cách tạo tài khoản" slices={insights.signups} unit="khách" />
      <SliceList
        title="Giới tính"
        description={`${countText(insights.phoneCount)}/${countText(report.customers.length)} khách có số điện thoại`}
        slices={insights.genders}
        unit="khách"
      />
    </Pair>
    <Pair>
      <SliceList
        title="Đơn theo tỉnh thành"
        description="Theo nơi nhận hàng, trong kỳ"
        slices={report.provinces.map(({ name, orders, netSalesVnd }) => ({
          ...{ label: name ?? 'Nhận trực tiếp', count: orders, amountVnd: netSalesVnd },
        }))}
        unit="đơn"
      />
      <SliceList title="Khách theo tỉnh thành" slices={insights.provinces} unit="khách" />
    </Pair>
    <Pair>
      <SliceList title="Nguồn của đơn đầu tiên" slices={insights.firstSources} unit="khách" />
      <FigureTable
        title="Khách theo tháng tạo tài khoản"
        emptyText="Chưa có tài khoản nào."
        rows={report.cohorts}
        rowKey={({ month }) => month}
        columns={[
          { header: 'Tháng', render: ({ month }) => dayText(month) },
          { header: 'Tài khoản', render: ({ accounts }) => countText(accounts) },
          {
            header: 'Đã mua',
            render: ({ buyers, accounts }) => `${countText(buyers)} (${percentText(shareOf(buyers, accounts))})`,
          },
          { header: 'Mua lại', render: ({ repeatBuyers }) => countText(repeatBuyers) },
          { header: 'Đã chi', render: ({ spentVnd }) => <Money amountVnd={spentVnd} size="sm" /> },
        ]}
      />
    </Pair>
  </Section>
);

interface ICustomersTabProps {
  readonly orders: PlacedOrders;
  readonly report: CustomerStatistics;
}

/** Who buys, who may leave and who only looks, until the last day of the period. */
export const CustomersTab = ({ orders, report }: ICustomersTabProps) => {
  const { customers, points } = report;
  const { series, current } = orders;
  const insights = readCustomers(customers);
  return (
    <div className="space-y-8">
      <Section title="Khách trong kỳ" note="So với kỳ trước">
        <Figures figures={periodFigures(orders)} />
        <Pair isWideFirst>
          <SeriesChartCard
            isFilling
            title="Khách mua và tài khoản mới"
            categories={series.map(({ key }) => pointText(key))}
            series={[
              { name: 'Khách mua', type: 'bar', values: series.map(({ buyers }) => buyers) },
              {
                ...{ name: 'Tài khoản mới', type: 'line' },
                values: series.map(({ newCustomers }) => newCustomers),
              },
            ]}
            formatValue={countText}
          />
          <Ranking
            title="Khách mua nhiều nhất trong kỳ"
            emptyText="Chưa có đơn trong kỳ."
            items={insights.biggestInPeriod.slice(0, MAX_RANKED)}
            itemKey={keyOf}
            nameOf={(customer) => <PersonLink person={customer} />}
            detailOf={({ periodOrders, periodSpentVnd }) => (
              <>
                {periodOrders} đơn · <Money amountVnd={periodSpentVnd} size="sm" />
              </>
            )}
          />
        </Pair>
      </Section>
      <Section title="Toàn bộ khách hàng" note="Đến ngày cuối của kỳ">
        <Figures figures={allTimeFigures(customers.length, insights)} />
        <Arrive className="grid min-w-0">
          <Insights title="Việc nên làm với khách" insights={worksOf(insights, report)} isWide />
        </Arrive>
        <Pair>
          <SliceList
            title="Nhóm khách"
            description="Tiền là tổng đã chi từ trước đến nay"
            slices={customersBySegment(customers).filter(({ count }) => count > 0)}
            unit="khách"
          />
          <SliceList
            title="Hạng thành viên"
            description={`Trong kỳ: tích ${countText(points.earned)} điểm, dùng ${countText(points.used)} điểm`}
            slices={insights.tiers}
            unit="khách"
          />
        </Pair>
      </Section>
      <PeopleToWrite insights={insights} report={report} />
      <WhoTheyAre insights={insights} report={report} />
      <Pair>
        <Ranking
          title="Khách giữ nhiều điểm nhất"
          description="Điểm dùng được ngay: nhắc họ đổi quà hoặc mã giảm giá"
          emptyText="Chưa có khách nào có điểm."
          items={insights.mostPoints.slice(0, MAX_RANKED)}
          itemKey={keyOf}
          nameOf={(customer) => <PersonLink person={customer} />}
          detailOf={({ tier, pointsAvailable }) => `${tierText(tier)} · ${countText(pointsAvailable)} điểm`}
        />
        <FormPageSection look="mist" title="Đánh giá sản phẩm">
          <p className="text-sm">
            {current.reviews === 0
              ? 'Chưa có đánh giá mới trong kỳ.'
              : `${countText(current.reviews)} đánh giá mới, trung bình ${decimalText(current.ratingAverage)} trên 5 sao.`}
          </p>
        </FormPageSection>
      </Pair>
      <CustomerDirectory report={report} />
    </div>
  );
};
