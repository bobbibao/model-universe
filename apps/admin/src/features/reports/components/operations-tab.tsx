import { Arrive } from '@mu/ui';
import { countText } from '../utils/report';
import { bandSlices, daysText, hoursText, named, OPERATIONS, type PlacedOrders } from '../utils/statistics';
import { KeptAndCancelled } from './sales-tab';
import { Figures, type IFigure, Pair, Ranking, Section, SliceList } from './statistics-parts';

type OperationKey = (typeof OPERATIONS)[number]['key'];

const figuresOf = ({ current, previous, operations }: PlacedOrders): readonly IFigure[] => [
  { label: 'Giờ xác nhận đơn', now: operations.confirmHoursAverage, detail: 'Trung bình, từ lúc đặt đến lúc xác nhận' },
  {
    label: 'Ngày tới tay khách',
    now: operations.deliveryDaysAverage,
    detail: 'Trung bình, từ lúc đặt đến lúc giao xong',
  },
  {
    ...{ label: 'Đơn hủy', now: current.cancelledOrders, before: previous.cancelledOrders, isLowerBetter: true },
  },
  {
    ...{ label: 'Yêu cầu trả hàng', now: operations.returnStatuses.reduce((sum, { count }) => sum + count, 0) },
    detail: 'Khách gửi trong kỳ',
  },
];

const OperationList = ({ report, of }: { readonly report: PlacedOrders; readonly of: OperationKey }) =>
  OPERATIONS.filter(({ key }) => key === of).map(({ key, title, labels }) => (
    <SliceList
      key={key}
      title={title}
      slices={named(report.operations[key], labels)}
      unit={key === 'returnStatuses' ? 'yêu cầu' : 'đơn'}
      hasAmounts={key !== 'returnStatuses'}
    />
  ));

/** How fast and by which way the orders of the period went through the shop. */
export const OperationsTab = ({ report }: { readonly report: PlacedOrders }) => {
  const { operations, searches } = report;
  return (
    <div className="space-y-8">
      <Section title="Tốc độ xử lý">
        <Figures figures={figuresOf(report)} />
        <Pair>
          <SliceList
            title="Thời gian xác nhận đơn"
            slices={bandSlices(operations.confirmHours, hoursText)}
            unit="đơn"
            hasAmounts={false}
          />
          <SliceList
            title="Thời gian đến khi giao xong"
            description="Đơn giao xong trong kỳ"
            slices={bandSlices(operations.deliveryDays, daysText)}
            unit="đơn"
            hasAmounts={false}
          />
        </Pair>
      </Section>
      <Section title="Trạng thái đơn" note="Lúc này, của các đơn đặt trong kỳ">
        <Pair>
          <OperationList report={report} of="statuses" />
          <OperationList report={report} of="paymentStatuses" />
        </Pair>
        <Arrive className="grid min-w-0">
          <KeptAndCancelled report={report} />
        </Arrive>
      </Section>
      <Section title="Giao nhận và thanh toán">
        <Pair>
          <OperationList report={report} of="fulfillmentMethods" />
          <OperationList report={report} of="paymentPlans" />
        </Pair>
        <Arrive className="grid min-w-0">
          <OperationList report={report} of="shippingPayers" />
        </Arrive>
      </Section>
      <Section title="Nguồn và kênh">
        <Pair>
          <OperationList report={report} of="sources" />
          <OperationList report={report} of="channels" />
        </Pair>
      </Section>
      <Section title="Hủy, trả hàng và tìm kiếm">
        <Pair>
          <OperationList report={report} of="cancelReasons" />
          <OperationList report={report} of="returnStatuses" />
        </Pair>
        <Arrive className="grid min-w-0">
          {' '}
          <Ranking
            title="Khách tìm gì nhiều nhất"
            emptyText="Chưa có lượt tìm nào trong kỳ."
            items={searches}
            itemKey={({ query }) => query}
            nameOf={({ query }) => query}
            detailOf={({ count }) => `${countText(count)} lần`}
          />
        </Arrive>
      </Section>
    </div>
  );
};
