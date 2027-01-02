import { DataTable, type IDataTableColumn, Image, ListPage, Money, StatusBadge } from '@mu/ui';
import { Link, type LoaderFunctionArgs, useLoaderData, useNavigation, useSearchParams } from 'react-router';
import {
  CONDITION_LABELS,
  LISTING_STATUSES,
  listingPath,
  type ListingRow,
  loadListings,
  PAGE_SIZE,
  partnerPath,
} from '../utils/partner';

export const loader = ({ request }: LoaderFunctionArgs) => loadListings(request.url);

const COLUMNS: readonly IDataTableColumn<ListingRow>[] = [
  {
    key: 'imageUrl',
    header: 'Ảnh',
    isEssential: true,
    render: ({ imageUrl }) => (
      <Image
        src={imageUrl}
        alt=""
        fit="contain"
        className="size-full"
        containerClassName="size-10 rounded-control bg-fill"
      />
    ),
  },
  {
    key: 'name',
    header: 'Tin đăng',
    isEssential: true,
    className: 'min-w-56',
    render: ({ id, name, sku }) => (
      <>
        <Link to={listingPath(id)} className="line-clamp-1 font-medium hover:underline">
          {name}
        </Link>
        <span className="block text-xs text-muted dark:text-bodydark">
          #{id} · {sku}
        </span>
      </>
    ),
  },
  {
    key: 'partnerName',
    header: 'Đối tác',
    className: 'whitespace-nowrap',
    render: ({ partnerId, partnerName }) => (
      <Link to={partnerPath(partnerId)} className="hover:underline">
        {partnerName ?? `Đối tác #${partnerId}`}
      </Link>
    ),
  },
  {
    key: 'condition',
    header: 'Loại hàng',
    className: 'whitespace-nowrap',
    render: ({ condition }) => CONDITION_LABELS[condition],
  },
  {
    key: 'priceVnd',
    header: 'Giá bán',
    className: 'whitespace-nowrap',
    render: ({ priceVnd, stock }) => (
      <>
        <Money amountVnd={priceVnd} size="sm" />
        <span className="block text-xs text-muted dark:text-bodydark">Tồn kho: {stock}</span>
      </>
    ),
  },
  {
    key: 'dispatchDays',
    header: 'Giao hàng',
    className: 'whitespace-nowrap',
    render: ({ dispatchDays }) => `${dispatchDays} ngày`,
  },
  {
    key: 'status',
    header: 'Trạng thái',
    isEssential: true,
    render: ({ status }) => (
      <StatusBadge status={LISTING_STATUSES[status].look} label={LISTING_STATUSES[status].label} />
    ),
  },
];

export const Page = () => {
  const { page, queue } = useLoaderData<typeof loader>();
  const [, setSearch] = useSearchParams();
  const isLoading = useNavigation().state === 'loading';
  const totalPages = Math.max(1, Math.ceil(queue.count / PAGE_SIZE));

  return (
    <ListPage isFitted title="Hàng của đối tác" subtitle="Chờ duyệt xếp trước">
      <DataTable
        columns={COLUMNS}
        data={queue.rows}
        rowKey={({ id }) => id}
        isRowLink
        isLoading={isLoading}
        emptyText="Chưa có tin đăng nào của đối tác. Sản phẩm đối tác gửi duyệt và đang mở bán sẽ hiện tại đây."
        pagination={{ page, total: queue.count, totalPages }}
        onPageChange={(next) => {
          setSearch(next > 1 ? { page: String(next) } : {});
        }}
        storageKey="admin-partner-listings"
        labels={{ tableRegion: 'Danh sách hàng của đối tác', recordCount: (count) => `${count} tin đăng` }}
      />
    </ListPage>
  );
};
