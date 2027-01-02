import { Button, DataTable, type IDataTableColumn, Image, ListPage, Money } from '@mu/ui';
import {
  Link,
  type LoaderFunctionArgs,
  useLoaderData,
  useNavigation,
  useOutletContext,
  useSearchParams,
} from 'react-router';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { paginationOf } from '../../../lib/utils/list-size';
import { type IAdminSession, partRightsOf } from '../../session/utils/session';
import { PartFilters } from '../components/part-filters';
import { PartStatusBadge } from '../components/part-status';
import { loadPartCategories, loadPartConditions, partPath, type PartRow } from '../utils/part';
import { type IPartQuery, partSearch, readPartQuery, requestOf, sortOf, toSortState } from '../utils/part-query';

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const query = readPartQuery(new URL(request.url).searchParams);
  const [found, categories, conditions] = await Promise.all([
    shopApi.GET('/api/v1/admin/parts', { params: { query: requestOf(query) } }),
    loadPartCategories(),
    loadPartConditions(),
  ]);
  return { query, categories, conditions, parts: bodyOf(found) };
};

const COST: IDataTableColumn<PartRow> = {
  key: 'costVnd',
  header: 'Giá vốn',
  className: 'whitespace-nowrap',
  render: ({ costVnd }) => (costVnd === null ? 'Chưa có' : <Money amountVnd={costVnd} size="sm" />),
};

const COLUMNS: readonly IDataTableColumn<PartRow>[] = [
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
    header: 'Tên đồ lẻ',
    isSortable: true,
    isEssential: true,
    className: 'min-w-56',
    render: ({ id, name, sku }) => (
      <>
        <Link to={partPath(id)} className="line-clamp-1 font-medium hover:underline" title={name}>
          {name}
        </Link>
        <span className="line-clamp-1 text-xs break-all text-muted dark:text-bodydark">{sku}</span>
      </>
    ),
  },
  { key: 'categoryName', header: 'Danh mục', className: 'min-w-32' },
  {
    key: 'modelNames',
    header: 'Mô hình tương thích',
    className: 'min-w-44',
    render: ({ modelNames: [first, ...others] }) =>
      first === undefined ? 'Chưa chọn' : `${first}${others.length > 0 ? ` +${others.length}` : ''}`,
  },
  { key: 'conditionName', header: 'Tình trạng', className: 'min-w-32' },
  {
    key: 'listPriceVnd',
    header: 'Giá bán',
    isSortable: true,
    className: 'whitespace-nowrap',
    render: ({ listPriceVnd, salePriceVnd }) =>
      listPriceVnd === 0 ? (
        'Chưa có'
      ) : (
        <>
          <Money amountVnd={salePriceVnd} size="sm" />
          {salePriceVnd < listPriceVnd ? (
            <span className="block">
              <Money amountVnd={listPriceVnd} size="xs" tone="muted" isStrikethrough />
            </span>
          ) : null}
        </>
      ),
  },
  {
    key: 'stock',
    header: 'Tồn kho',
    isSortable: true,
    render: ({ stock }) => <span className={stock === 0 ? 'font-medium text-danger' : ''}>{stock}</span>,
  },
  { key: 'status', header: 'Trạng thái', render: ({ status }) => <PartStatusBadge status={status} /> },
];

export const Page = () => {
  const { query, categories, conditions, parts } = useLoaderData<typeof loader>();
  const rights = partRightsOf(useOutletContext<IAdminSession>());
  const [, setSearch] = useSearchParams();
  const isLoading = useNavigation().state === 'loading';
  const show = (next: Partial<IPartQuery>): void => {
    setSearch(partSearch({ ...query, page: 1, ...next }), { replace: 'q' in next });
  };
  const sort = toSortState(query.sort);
  const status = COLUMNS.length - 1;

  return (
    <ListPage
      isFitted
      title="Đồ lẻ"
      actions={
        rights.canPrepare ? (
          <Button asChild>
            <Link to="/parts/new">Thêm đồ lẻ</Link>
          </Button>
        ) : undefined
      }
      filters={
        <PartFilters
          query={query}
          categories={categories}
          conditions={conditions}
          isLoading={isLoading}
          onChange={show}
        />
      }
    >
      <DataTable
        columns={rights.canSeeCosts ? [...COLUMNS.slice(0, status), COST, ...COLUMNS.slice(status)] : COLUMNS}
        data={parts.items}
        rowKey={({ id }) => id}
        isRowLink
        isLoading={isLoading}
        emptyText="Không tìm thấy đồ lẻ nào."
        {...(sort && { sort })}
        onSortChange={(next) => {
          show({ sort: sortOf(next) });
        }}
        pagination={paginationOf(parts)}
        onPageChange={(page) => {
          show({ page });
        }}
        storageKey="admin-parts"
        labels={{ tableRegion: 'Danh sách đồ lẻ', recordCount: (count) => `${count} đồ lẻ` }}
      />
    </ListPage>
  );
};
