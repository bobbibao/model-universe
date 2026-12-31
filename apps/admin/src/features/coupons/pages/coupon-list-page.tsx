import {
  Button,
  ConfirmDialog,
  DataTable,
  FilterBar,
  formatDate,
  formatVnd,
  type IDataTableColumn,
  ListPage,
  Select,
  StatusBadge,
  useToast,
} from '@mu/ui';
import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Alert } from '../../../components/feedback/alert';
import { LoadProblem } from '../../../components/feedback/load-problem';
import { useMeasuredList } from '../../../hooks/use-measured-list';
import { useReturnFocus } from '../../../lib/focus/focus-management';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { useSearchText } from '../../../hooks/use-search-text';
import { useWrite } from '../../../hooks/use-write';
import { paginationOf } from '../../../lib/utils/list-size';
import { type CouponRow, couponState, isEditable, removeCoupon } from '../utils/coupon';
import { CouponForm } from '../components/coupon-form';

const ALL = 'all';
const STATUSES = [
  { value: 'active', label: 'Đang áp dụng' },
  { value: 'expired', label: 'Hết hạn' },
  { value: 'inactive', label: 'Tạm dừng' },
] as const;
const SORTS = ['id', 'code', 'discountPercent', 'usageCount', 'startsAt', 'expiresAt'] as const;

const readQuery = (search: URLSearchParams) => ({
  search: search.get('q') ?? '',
  status: STATUSES.find(({ value }) => value === search.get('status'))?.value,
  sort: SORTS.find((known) => known === search.get('sort')) ?? 'id',
  direction: search.get('direction') === 'asc' ? ('asc' as const) : ('desc' as const),
  page: Math.max(1, Math.trunc(Number(search.get('page'))) || 1),
});
type CouponQuery = ReturnType<typeof readQuery>;

const BenefitText = ({ coupon }: { readonly coupon: CouponRow }) => {
  const { benefitType, fixedAmountVnd, discountPercent, maxDiscountVnd, maxShippingVnd, minOrderVnd } = coupon;
  const discount = fixedAmountVnd > 0 ? formatVnd(fixedAmountVnd) : `${discountPercent}%`;
  const limits = [
    maxDiscountVnd === null ? '' : `Tối đa ${formatVnd(maxDiscountVnd)}`,
    minOrderVnd > 0 ? `Đơn từ ${formatVnd(minOrderVnd)}` : '',
  ].filter(Boolean);
  return (
    <>
      <span className="font-medium">
        {benefitType === 'freeship' ? `Phí vận chuyển, tới ${formatVnd(maxShippingVnd ?? 0)}` : discount}
      </span>
      {limits.length > 0 ? (
        <span className="line-clamp-1 text-xs text-muted dark:text-bodydark">{limits.join(' · ')}</span>
      ) : null}
    </>
  );
};

const COLUMNS: readonly IDataTableColumn<CouponRow>[] = [
  {
    key: 'code',
    header: 'Mã',
    isSortable: true,
    isEssential: true,
    className: 'min-w-44',
    render: ({ code, title }) => (
      <>
        <span className="font-medium">{code}</span>
        <span className="line-clamp-1 text-xs text-muted dark:text-bodydark">{title}</span>
      </>
    ),
  },
  {
    key: 'discountPercent',
    header: 'Ưu đãi',
    isSortable: true,
    isEssential: true,
    className: 'min-w-56',
    render: (coupon) => <BenefitText coupon={coupon} />,
  },
  {
    key: 'usageCount',
    header: 'Đã dùng',
    isSortable: true,
    className: 'whitespace-nowrap',
    render: ({ usageCount, usageLimit, budgetUsedVnd, budgetVnd }) => (
      <>
        {usageLimit === null ? `${usageCount} lượt` : `${usageCount}/${usageLimit} lượt`}
        {budgetVnd === null ? null : (
          <span className="block text-xs text-muted dark:text-bodydark">
            {formatVnd(budgetUsedVnd)} / {formatVnd(budgetVnd)}
          </span>
        )}
      </>
    ),
  },
  {
    key: 'startsAt',
    header: 'Bắt đầu',
    isSortable: true,
    className: 'whitespace-nowrap',
    render: ({ startsAt }) => formatDate(startsAt),
  },
  {
    key: 'expiresAt',
    header: 'Kết thúc',
    isSortable: true,
    className: 'whitespace-nowrap',
    render: ({ expiresAt }) => formatDate(expiresAt),
  },
  {
    key: 'status',
    header: 'Trạng thái',
    isEssential: true,
    className: 'whitespace-nowrap',
    render: (coupon) => {
      const { look, label } = couponState(coupon, new Date());
      return <StatusBadge status={look} label={label} />;
    },
  },
];

type Opened =
  { readonly kind: 'form'; readonly coupon?: CouponRow } | { readonly kind: 'remove'; readonly coupon: CouponRow };

export const Page = () => {
  const [search, setSearch] = useSearchParams();
  const { notify } = useToast();
  const { write, problem, clearProblem } = useWrite();
  const pageContainer = useRef<HTMLElement>(null);
  const [opened, setOpened] = useState<Opened>();

  useReturnFocus(opened !== undefined, pageContainer);

  const open = (next: Opened): void => {
    clearProblem();
    setOpened(next);
  };

  const query = readQuery(search);
  const show = (change: Partial<CouponQuery>, replace = false): void => {
    const next = { ...query, page: 1, ...change };
    setSearch(
      {
        ...(next.search && { q: next.search }),
        ...(next.status && { status: next.status }),
        ...(next.sort !== 'id' && { sort: next.sort }),
        ...(next.direction === 'asc' && { direction: 'asc' }),
        ...(next.page > 1 && { page: String(next.page) }),
      },
      { replace: replace || 'search' in change },
    );
  };
  const [text, setText] = useSearchText(query.search, (q) => {
    show({ search: q });
  });

  const {
    data: coupons,
    isLoading,
    problem: loadProblem,
    reload,
  } = useMeasuredList({
    containerRef: pageContainer,
    page: query.page,
    queryKey: JSON.stringify({
      search: query.search,
      status: query.status,
      sort: query.sort,
      direction: query.direction,
    }),
    onPageChange: (page) => {
      show({ page }, true);
    },
    load: async (page, perPage) => {
      const { status, ...asked } = query;
      const sent = { ...asked, page, perPage, ...(status && { status }) };
      return bodyOf(await shopApi.GET('/api/v1/admin/coupons', { params: { query: sent } }));
    },
  });

  const close = (): void => {
    setOpened(undefined);
  };
  const remove = async ({ id, code }: CouponRow): Promise<void> => {
    await write(async () => {
      await removeCoupon(id);
      await reload();
      notify({ tone: 'success', title: `Đã xóa mã ${code}.` });
    });
  };

  const actions: IDataTableColumn<CouponRow> = {
    key: 'actions',
    header: 'Thao tác',
    isEssential: true,
    render: (coupon) =>
      isEditable(coupon) ? (
        <div className="flex gap-1">
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Sửa mã ${coupon.code}`}
            onClick={() => {
              open({ kind: 'form', coupon });
            }}
          >
            Sửa
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Xóa mã ${coupon.code}`}
            onClick={() => {
              open({ kind: 'remove', coupon });
            }}
          >
            Xóa
          </Button>
        </div>
      ) : (
        <span className="text-xs text-muted dark:text-bodydark">Đã cấp cho khách</span>
      ),
  };

  return (
    <ListPage
      ref={pageContainer}
      isFitted
      title="Mã ưu đãi"
      banner={
        problem || loadProblem ? (
          <div className="space-y-2">
            {problem ? <Alert>{problem}</Alert> : null}
            {loadProblem ? (
              <LoadProblem isLoading={isLoading} onRetry={() => void reload()}>
                {loadProblem}
              </LoadProblem>
            ) : null}
          </div>
        ) : undefined
      }
      actions={
        <Button
          onClick={() => {
            open({ kind: 'form' });
          }}
        >
          Thêm mã
        </Button>
      }
      filters={
        <FilterBar
          className="border-0 bg-transparent p-0 shadow-none dark:bg-transparent"
          searchValue={text}
          onSearchChange={setText}
          searchPlaceholder="Tìm theo mã hoặc tiêu đề…"
          isSearchLoading={isLoading}
        >
          <Select
            aria-label="Trạng thái"
            className="sm:w-52"
            value={query.status ?? ALL}
            options={[{ value: ALL, label: 'Tất cả trạng thái' }, ...STATUSES]}
            onValueChange={(value) => {
              show({ status: STATUSES.find((known) => known.value === value)?.value });
            }}
          />
        </FilterBar>
      }
    >
      <DataTable
        columns={[...COLUMNS, actions]}
        data={coupons?.items ?? []}
        rowKey={({ id }) => id}
        isLoading={isLoading}
        emptyText='Không có mã ưu đãi phù hợp. Các mã giảm giá và miễn phí vận chuyển sẽ hiện tại đây; bấm "Thêm mã" để tạo mới.'
        sort={{ key: query.sort, direction: query.direction }}
        onSortChange={({ key, direction }) => {
          const sort = SORTS.find((known) => known === key);
          if (sort) show({ sort, direction });
        }}
        pagination={coupons ? paginationOf(coupons) : undefined}
        onPageChange={(next) => {
          show({ page: next });
        }}
        storageKey="admin-coupons"
        labels={{ tableRegion: 'Danh sách mã ưu đãi', recordCount: (count) => `${count} mã` }}
      />
      {opened?.kind === 'form' ? <CouponForm coupon={opened.coupon} onClose={close} onSaved={reload} /> : null}
      {opened?.kind === 'remove' ? (
        <ConfirmDialog
          isOpen
          onOpenChange={close}
          tone="danger"
          title={`Xóa mã ${opened.coupon.code}?`}
          description="Mã đã dùng trong đơn hàng chỉ có thể tạm dừng."
          confirmLabel="Xóa mã"
          onConfirm={() => remove(opened.coupon)}
        />
      ) : null}
    </ListPage>
  );
};
