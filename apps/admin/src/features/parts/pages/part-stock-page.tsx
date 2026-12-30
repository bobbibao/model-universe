import { FilterBar, ListPage, Select } from '@mu/ui';
import { type LoaderFunctionArgs, useLoaderData, useNavigation, useOutletContext, useSearchParams } from 'react-router';
import { DateField } from '../../../components/forms/fields';
import { useSearchText } from '../../../hooks/use-search-text';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { paginationOf, rowsInWindow } from '../../../lib/utils/list-size';
import { type IAdminSession, partRightsOf } from '../../session/utils/session';
import { MovementTable } from '../components/movement-table';

const ALL = 'all';
const DIRECTIONS = [
  { value: 'in', label: 'Vào kho' },
  { value: 'out', label: 'Ra khỏi kho' },
] as const;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const readQuery = (search: URLSearchParams) => {
  const dayOf = (key: string): string | undefined => DAY.exec(search.get(key) ?? '')?.[0];
  return {
    page: Math.max(1, Math.trunc(Number(search.get('page'))) || 1),
    q: search.get('q')?.trim() ?? '',
    direction: DIRECTIONS.find(({ value }) => value === search.get('direction'))?.value,
    from: dayOf('from'),
    to: dayOf('to'),
  };
};
type Query = ReturnType<typeof readQuery>;

const filterOf = ({ q, direction, from, to }: Query) => ({
  ...(q && { q }),
  ...(direction && { direction }),
  ...(from && { from }),
  ...(to && { to }),
});

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const query = readQuery(new URL(request.url).searchParams);
  const asked = { ...filterOf(query), page: query.page, perPage: rowsInWindow() };
  return {
    query,
    movements: bodyOf(await shopApi.GET('/api/v1/admin/part-stock/movements', { params: { query: asked } })),
  };
};

export const Page = () => {
  const { query, movements } = useLoaderData<typeof loader>();
  const { canSeeCosts } = partRightsOf(useOutletContext<IAdminSession>());
  const [, setSearch] = useSearchParams();
  const isLoading = useNavigation().state === 'loading';
  const show = (next: Partial<Query>): void => {
    const { page, ...asked } = { ...query, page: 1, ...next };
    setSearch({ ...filterOf({ page, ...asked }), ...(page > 1 && { page: String(page) }) }, { replace: 'q' in next });
  };
  const [text, setText] = useSearchText(query.q, (q) => {
    show({ q });
  });

  return (
    <ListPage
      isFitted
      title="Nhập xuất đồ lẻ"
      subtitle="Mở một đồ lẻ để nhập, xuất hoặc kiểm kho."
      filters={
        <FilterBar
          className="border-0 bg-transparent p-0 shadow-none dark:bg-transparent"
          searchValue={text}
          onSearchChange={setText}
          searchPlaceholder="Tìm theo tên, SKU, danh mục hoặc mô hình…"
          isSearchLoading={isLoading}
        >
          <Select
            aria-label="Chiều"
            className="sm:w-40"
            value={query.direction ?? ALL}
            options={[{ value: ALL, label: 'Vào và ra' }, ...DIRECTIONS]}
            onValueChange={(value) => {
              show({ direction: DIRECTIONS.find((option) => option.value === value)?.value });
            }}
          />
          <DateField
            label="Từ ngày"
            value={query.from ?? ''}
            onValueChange={(from) => {
              show({ from: DAY.test(from) ? from : undefined });
            }}
          />
          <DateField
            label="Đến ngày"
            value={query.to ?? ''}
            onValueChange={(to) => {
              show({ to: DAY.test(to) ? to : undefined });
            }}
          />
        </FilterBar>
      }
    >
      <MovementTable
        hasParts
        movements={movements.items}
        canSeeCosts={canSeeCosts}
        isLoading={isLoading}
        pagination={paginationOf(movements)}
        onPageChange={(page) => {
          show({ page });
        }}
      />
    </ListPage>
  );
};
