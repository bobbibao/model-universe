import { Button, DataTable, FilterBar, type IDataTableColumn, ListPage, StatusBadge, Tabs } from '@mu/ui';
import { useState } from 'react';
import {
  type LoaderFunctionArgs,
  useLoaderData,
  useNavigation,
  useOutletContext,
  useRevalidator,
  useSearchParams,
} from 'react-router';
import { useSearchText } from '../../../hooks/use-search-text';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { paginationOf, rowsInWindow, TABS_PX } from '../../../lib/utils/list-size';
import { type IAdminSession, partRightsOf } from '../../session/utils/session';
import { ConditionSection } from '../components/condition-section';
import { ModelModal } from '../components/model-modal';
import { loadPartConditions, type PartModel } from '../utils/part';

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const search = new URL(request.url).searchParams;
  const q = search.get('q')?.trim() ?? '';
  const page = Math.max(1, Math.trunc(Number(search.get('page'))) || 1);
  const query = { page, perPage: rowsInWindow(TABS_PX), ...(q && { q }) };
  const [models, conditions] = await Promise.all([
    shopApi.GET('/api/v1/admin/part-models', { params: { query } }),
    loadPartConditions(),
  ]);
  return { q, models: bodyOf(models), conditions };
};

const COLUMNS: readonly IDataTableColumn<PartModel>[] = [
  {
    key: 'name',
    header: 'Mô hình',
    isEssential: true,
    className: 'min-w-56',
    render: ({ name, code, nameEn, nameZh, isActive }) => (
      <>
        <span className="flex items-center gap-2 font-medium">
          {name}
          {isActive ? null : <StatusBadge size="sm" status="paused" label="Đang ẩn" />}
        </span>
        <span className="text-xs text-muted dark:text-bodydark">
          {[code, nameEn, nameZh].filter(Boolean).join(' · ')}
        </span>
      </>
    ),
  },
  { key: 'brandName', header: 'Thương hiệu' },
  { key: 'series', header: 'Dòng', render: ({ series }) => series ?? '' },
  { key: 'scale', header: 'Tỉ lệ', render: ({ scale }) => scale ?? '' },
  { key: 'partCount', header: 'Số đồ lẻ', className: 'tabular-nums' },
];

export const Page = () => {
  const { q, models, conditions } = useLoaderData<typeof loader>();
  const { canPrepare, isManager } = partRightsOf(useOutletContext<IAdminSession>());
  const { revalidate } = useRevalidator();
  const [, setSearch] = useSearchParams();
  const isLoading = useNavigation().state === 'loading';
  const [edited, setEdited] = useState<{ readonly model?: PartModel }>();
  const [text, setText] = useSearchText(q, (next) => {
    setSearch(next ? { q: next } : {}, { replace: true });
  });
  const actions: IDataTableColumn<PartModel> = {
    key: 'actions',
    header: <span className="sr-only">Thao tác</span>,
    isEssential: true,
    render: (model) => (
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Sửa ${model.name}`}
        onClick={() => {
          setEdited({ model });
        }}
      >
        Sửa
      </Button>
    ),
  };

  return (
    <ListPage
      isFitted
      title="Mô hình tương thích"
      actions={
        canPrepare ? (
          <Button
            onClick={() => {
              setEdited({});
            }}
          >
            Thêm mô hình
          </Button>
        ) : undefined
      }
    >
      <Tabs
        listLabel="Mô hình và tình trạng"
        defaultValue="models"
        items={[
          {
            value: 'models',
            label: 'Mô hình',
            content: (
              <>
                <FilterBar
                  className="mb-3 border-0 bg-transparent p-0 shadow-none dark:bg-transparent"
                  searchValue={text}
                  onSearchChange={setText}
                  searchPlaceholder="Tìm theo tên, tên gọi khác, mã hoặc thương hiệu…"
                  isSearchLoading={isLoading}
                />
                <DataTable
                  columns={isManager ? [...COLUMNS, actions] : COLUMNS}
                  data={models.items}
                  rowKey={({ id }) => id}
                  isLoading={isLoading}
                  emptyText="Không tìm thấy mô hình nào."
                  pagination={paginationOf(models)}
                  onPageChange={(page) => {
                    setSearch({ ...(q && { q }), page: String(page) });
                  }}
                  labels={{ tableRegion: 'Các mô hình tương thích', recordCount: (count) => `${count} mô hình` }}
                />
              </>
            ),
          },
          {
            value: 'conditions',
            label: 'Tình trạng đồ lẻ',
            content: <ConditionSection conditions={conditions} canManage={isManager} onChanged={revalidate} />,
          },
        ]}
      />
      {edited ? (
        <ModelModal
          {...edited}
          onClose={() => {
            setEdited(undefined);
          }}
          onSaved={() => revalidate()}
        />
      ) : null}
    </ListPage>
  );
};
