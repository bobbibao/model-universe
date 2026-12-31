import {
  Button,
  Checkbox,
  DataTable,
  DateTimeInput,
  FormField,
  FormPageSection,
  formatDateTime,
  type IDataTableColumn,
  ListPage,
  Money,
  Select,
  Tabs,
} from '@mu/ui';
import { useRef, useState } from 'react';
import {
  Link,
  type LoaderFunctionArgs,
  useLoaderData,
  useNavigation,
  useRevalidator,
  useSearchParams,
} from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { useRescueFocus } from '../../../lib/focus/focus-management';
import { bodyOf } from '../../../lib/api/api-answer';
import { slicePage } from '../../../lib/utils/page-slice';
import { shopApi } from '../../../lib/api/shop-api';
import { orderPath } from '../../orders/utils/order';
import { carrierLabelsOf, type LabelSize } from '../utils/delivery-writes';
import { OrdersToBook } from '../components/orders-to-book';
import { BatchActions, LABEL_SIZES, PrintBatches } from '../components/print-batches';
import { type IPrintQuery, PRINT_STATES, printSearch, type PrintState, readPrintQuery } from '../utils/print-query';
import { useLabels } from '../hooks/use-labels';

/** The most labels of one batch. */
const MAX_LABELS = 300;
const LABELS_PER_PAGE = 50;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const query = readPrintQuery(new URL(request.url).searchParams);
  const { state, day } = query;
  const [queue, batches] = await Promise.all([
    shopApi.GET('/api/v1/admin/shipping/print-queue', { params: { query: { state, ...(day && { day }) } } }),
    shopApi.GET('/api/v1/admin/shipping/print-batches'),
  ]);
  return { query, queue: bodyOf(queue), batches: bodyOf(batches) };
};

type Label = Awaited<ReturnType<typeof loader>>['queue']['labels'][number];

const COLUMNS: readonly IDataTableColumn<Label>[] = [
  {
    key: 'order',
    header: 'Đơn',
    isEssential: true,
    className: 'whitespace-nowrap',
    render: ({ orderId, orderCode, parcelIndex, parcelCount, cartonCode, createdAt }) => (
      <div className="relative flex flex-col justify-center max-sm:min-h-11">
        <span>
          <Link to={orderPath(orderId)} className="font-medium after:absolute after:inset-0 hover:underline">
            {orderCode}
          </Link>
          {parcelCount > 1 ? ` · kiện ${parcelIndex}/${parcelCount}` : ''}
        </span>
        <span className="block text-xs text-muted dark:text-bodydark">
          {[cartonCode && `Thùng ${cartonCode}`, formatDateTime(createdAt)].filter(Boolean).join(' · ')}
        </span>
      </div>
    ),
  },
  {
    key: 'carrier',
    header: 'Vận chuyển',
    render: ({ carrierName, carrierCode, trackingNumber, mode }) => (
      <>
        {carrierName}
        <span className="block text-xs text-muted wrap-anywhere dark:text-bodydark">
          {[carrierCode || trackingNumber, mode === 'simulate' && 'mô phỏng'].filter(Boolean).join(' · ')}
        </span>
      </>
    ),
  },
  {
    key: 'recipient',
    header: 'Người nhận',
    isEssential: true,
    className: 'min-w-44',
    render: ({ recipientName, phone, address }) => (
      <>
        <span className="font-medium">{recipientName}</span> · {phone}
        <span className="block text-xs text-muted wrap-anywhere dark:text-bodydark">{address}</span>
      </>
    ),
  },
  {
    key: 'items',
    header: 'Sản phẩm',
    className: 'min-w-40',
    render: ({ items }) => (
      <ul className="text-xs">
        {items.map(({ name, quantity }) => (
          <li key={name}>
            {quantity} × {name}
          </li>
        ))}
      </ul>
    ),
  },
  {
    key: 'cod',
    header: 'Thu hộ',
    className: 'whitespace-nowrap',
    render: ({ codAmountVnd }) => (codAmountVnd > 0 ? <Money amountVnd={codAmountVnd} size="sm" /> : 'Đã thanh toán'),
  },
  {
    key: 'printed',
    header: 'Đã in',
    className: 'whitespace-nowrap',
    render: ({ printedAt, printCount }) =>
      printedAt ? `In ${printCount} lần · ${formatDateTime(printedAt)}` : 'Chưa in',
  },
];

const SIZE_OPTIONS = (Object.keys(LABEL_SIZES) as LabelSize[]).map((value) => ({ value, label: LABEL_SIZES[value] }));

interface ICreatedBatch {
  readonly id: number;
  readonly labelCount: number;
}

interface IQueueProps {
  readonly labels: readonly Label[];
  readonly size: LabelSize;
  readonly onSizeChange: (size: LabelSize) => void;
  readonly isLoading: boolean;
  /** Kept by the page: the list may change, and with it this component, while labels are being made. */
  readonly printing: Pick<ReturnType<typeof useLabels>, 'print' | 'isBusy' | 'problem'>;
}

/** The labels to print now. Those never printed are chosen to begin with. */
const Queue = ({ labels, size, onSizeChange, isLoading, printing }: IQueueProps) => {
  const { print, isBusy, problem } = printing;
  const [page, setPage] = useState(1);
  const [left, setLeft] = useState<ReadonlySet<number>>(
    () => new Set(labels.filter(({ printedAt }) => printedAt).map(({ shipmentId }) => shipmentId)),
  );
  const chosen = labels.filter(({ shipmentId }) => !left.has(shipmentId));
  const { items: visibleLabels, pagination } = slicePage(labels, page, LABELS_PER_PAGE);

  const choose = (rows: readonly Label[], isChosen: boolean): void => {
    const next = new Set(left);
    for (const { shipmentId } of rows) {
      if (isChosen) next.delete(shipmentId);
      else next.add(shipmentId);
    }
    setLeft(next);
  };

  const selection: IDataTableColumn<Label> = {
    key: 'selection',
    isSelection: true,
    header: (
      <Checkbox
        aria-label="Chọn tất cả nhãn"
        disabled={labels.length === 0}
        checked={chosen.length > 0 && (chosen.length === labels.length || 'indeterminate')}
        onCheckedChange={(checked) => {
          choose(labels, checked === true);
        }}
      />
    ),
    render: (label) => (
      <Checkbox
        aria-label={`Chọn ${label.orderCode} kiện ${label.parcelIndex}`}
        checked={!left.has(label.shipmentId)}
        onCheckedChange={(checked) => {
          choose([label], checked === true);
        }}
      />
    ),
  };

  return (
    <div className="space-y-4">
      <p role="status" className="sr-only">
        {chosen.length === 0 ? 'Chưa chọn nhãn nào.' : `Đang chọn ${chosen.length} nhãn để in.`}
      </p>
      {problem ? <Alert>{problem}</Alert> : null}
      {chosen.length > MAX_LABELS ? (
        <Alert tone="warning">Mỗi đợt in tối đa {MAX_LABELS} nhãn. Hãy bỏ chọn bớt.</Alert>
      ) : null}
      <DataTable
        columns={[selection, ...COLUMNS]}
        data={visibleLabels}
        rowKey={({ shipmentId }) => shipmentId}
        isLoading={isLoading}
        emptyText="Không có kiện nào cần in. Các đơn đã tạo vận đơn và chờ lấy hàng sẽ hiện tại đây."
        pagination={pagination}
        onPageChange={setPage}
        storageKey="admin-print-queue"
        labels={{ tableRegion: 'Danh sách nhãn', recordCount: (count) => `${count} nhãn` }}
        actions={
          <>
            <Select
              aria-label="Khổ nhãn"
              className="w-full sm:w-56"
              value={size}
              options={SIZE_OPTIONS}
              onValueChange={(next) => {
                onSizeChange(SIZE_OPTIONS.find(({ value }) => value === next)?.value ?? 'A6');
              }}
            />
            <Button
              size="sm"
              isLoading={isBusy}
              disabled={chosen.length === 0 || chosen.length > MAX_LABELS}
              onClick={() => {
                void print(
                  chosen.map(({ shipmentId }) => shipmentId),
                  size,
                );
              }}
            >
              In {chosen.length} nhãn
            </Button>
          </>
        }
      />
    </div>
  );
};

export const Page = () => {
  const { query, queue, batches } = useLoaderData<typeof loader>();
  const { labels, counts, ordersWithoutWaybill } = queue;
  const [, setSearch] = useSearchParams();
  const { revalidate } = useRevalidator();
  const page = useRef<HTMLDivElement>(null);
  const isLoading = useNavigation().state === 'loading';
  const [size, setSize] = useState<LabelSize>('A6');
  const [currentBatch, setCurrentBatch] = useState<ICreatedBatch>();
  const currentActions = useLabels(() => Promise.resolve());

  const elsewhere = query.day !== null && query.state === 'unprinted' ? counts.unprinted - labels.length : 0;

  const show = (next: Partial<IPrintQuery>): void => {
    setSearch(printSearch({ ...query, ...next }));
  };

  const queueKey = labels.map(({ shipmentId, printCount }) => `${shipmentId}:${printCount}`).join();
  const armFocus = useRescueFocus(page, queueKey);

  const handlePrinted = async (batch: ICreatedBatch): Promise<void> => {
    setCurrentBatch(batch);
    armFocus();
    await revalidate();
  };
  const printing = useLabels(handlePrinted);

  return (
    <ListPage
      ref={page}
      title="In phiếu giao hàng"
      subtitle="Chọn các kiện còn ở cửa hàng và in một lần. PDF mở ở thẻ mới: in với tỉ lệ 100% và đúng khổ giấy đã chọn."
      banner={<OrdersToBook orders={ordersWithoutWaybill} onChanged={revalidate} />}
      filters={
        <div className="flex w-full min-w-0 flex-wrap items-end gap-3">
          <FormField label="Ngày tạo vận đơn" className="w-full sm:w-44">
            {(attrs) => (
              <DateTimeInput
                {...attrs}
                mode="date"
                value={query.day ?? ''}
                onValueChange={(day) => {
                  show({ day: day || null });
                }}
              />
            )}
          </FormField>
          <Button
            size="sm"
            variant={query.day === null ? 'primary' : 'secondary'}
            aria-pressed={query.day === null}
            onClick={() => {
              show({ day: null });
            }}
          >
            Mọi ngày
          </Button>
          <Tabs
            listLabel="Trạng thái in"
            variant="pill"
            className="max-w-full"
            value={query.state}
            onValueChange={(state) => {
              show({ state: state as PrintState });
            }}
            items={(Object.keys(PRINT_STATES) as PrintState[]).map((value) => ({
              value,
              label: value === 'all' ? PRINT_STATES.all : `${PRINT_STATES[value]} (${counts[value]})`,
            }))}
          />
        </div>
      }
    >
      {elsewhere > 0 ? (
        <Alert tone="info">Còn {elsewhere} nhãn chưa in của những ngày khác. Bấm “Mọi ngày” để xem.</Alert>
      ) : null}
      <div className="space-y-4">
        <Queue
          key={queueKey}
          labels={labels}
          size={size}
          onSizeChange={setSize}
          isLoading={isLoading}
          printing={printing}
        />
        {currentBatch ? (
          <FormPageSection
            title={`Đợt in #${currentBatch.id} · ${currentBatch.labelCount} nhãn`}
            description='Hộp thoại in mở ra: chọn máy in nhãn (hoặc "Lưu dưới dạng PDF"), khổ giấy đúng với khổ nhãn đã chọn, tỉ lệ 100%. Tải CSV để đối chiếu danh sách khi đóng gói.'
            className="p-4 sm:p-5"
          >
            {currentActions.problem ? <Alert>{currentActions.problem}</Alert> : null}
            <BatchActions
              batchId={currentBatch.id}
              isBusy={currentActions.isBusy}
              onPrint={currentActions.printPdf}
              onCarrierLabels={(batchId) => void currentActions.showCarrierLabels(() => carrierLabelsOf(batchId))}
            />
          </FormPageSection>
        ) : null}
        <PrintBatches batches={batches} />
      </div>
    </ListPage>
  );
};
