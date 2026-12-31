import type { operations } from '@mu/api-client';
import { DataTable, type IDataTableColumn, ListPage, Money, StatCard, StatusBadge } from '@mu/ui';
import { type ReactNode, useRef } from 'react';
import { Link, type ShouldRevalidateFunction, useLoaderData, useSearchParams } from 'react-router';
import { useTablePageSize } from '../../../hooks/use-table-page-size';
import { bodyOf } from '../../../lib/api/api-answer';
import { PHONE_ROWS } from '../../../lib/utils/list-size';
import { slicePage } from '../../../lib/utils/page-slice';
import { shopApi } from '../../../lib/api/shop-api';
import { orderCode, orderPath } from '../../orders/utils/order';
import { dayText } from '../../reports/utils/report';

type Reconciliation =
  operations['AdminLoyaltyController_listReconciliations_v1']['responses'][200]['content']['application/json'][number];

export const loader = async () => bodyOf(await shopApi.GET('/api/v1/admin/loyalty/reconciliations'));

/** Paging happens on the loaded list; only re-fetch when entering the page or explicitly revalidating. */
export const shouldRevalidate: ShouldRevalidateFunction = ({ currentUrl, nextUrl }) =>
  currentUrl.pathname !== nextUrl.pathname || currentUrl.href === nextUrl.href;

const givenVnd = ({ voucherDiscountVnd, rankDiscountVnd, shippingDiscountVnd }: Reconciliation['report']['orders']) =>
  voucherDiscountVnd + rankDiscountVnd + shippingDiscountVnd;

const OrderLinks = ({ label, ids }: { readonly label: string; readonly ids: readonly number[] }) =>
  ids.length === 0 ? null : (
    <li>
      {label}:{' '}
      {ids.map((id, index) => (
        <span key={id}>
          {index > 0 ? ', ' : ''}
          <Link to={orderPath(id)} className="font-medium underline">
            {orderCode(id)}
          </Link>
        </span>
      ))}
    </li>
  );

const Problems = ({ problems }: Pick<Reconciliation['report'], 'problems'>) => (
  <ul className="mt-1 space-y-0.5 text-xs">
    <OrderLinks label="Đơn bị lỗ" ids={problems.negativeProfitOrderIds} />
    <OrderLinks label="Cộng điểm hai lần" ids={problems.doubleEarnedOrderIds} />
    {problems.changedPriceProductIds.length > 0 ? (
      <li>
        <Link to="/pricing/approvals?filter=mismatched" className="font-medium underline">
          {problems.changedPriceProductIds.length} sản phẩm đổi giá sau khi duyệt
        </Link>
      </li>
    ) : null}
  </ul>
);

const Small = ({ children }: { readonly children: ReactNode }) => (
  <span className="block text-xs text-muted dark:text-bodydark">{children}</span>
);

const COLUMNS: readonly IDataTableColumn<Reconciliation>[] = [
  { key: 'day', header: 'Ngày', isEssential: true, className: 'whitespace-nowrap', render: ({ day }) => dayText(day) },
  {
    key: 'problemCount',
    header: 'Vấn đề',
    isEssential: true,
    className: 'min-w-44',
    render: ({ problemCount, report }) => (
      <>
        <StatusBadge
          status={problemCount > 0 ? 'danger' : 'settled'}
          label={problemCount > 0 ? `${problemCount} vấn đề` : 'Ổn'}
        />
        {problemCount > 0 ? <Problems problems={report.problems} /> : null}
      </>
    ),
  },
  {
    key: 'orders',
    header: 'Đơn hàng',
    className: 'whitespace-nowrap',
    render: ({ report: { orders } }) => (
      <>
        {orders.orders} đơn, {orders.withBenefits} có ưu đãi
        <Small>
          {orders.stackValid} cộng ưu đãi hạng · {orders.cancelled} đã hủy
        </Small>
      </>
    ),
  },
  {
    key: 'given',
    header: 'Đã giảm',
    className: 'whitespace-nowrap',
    render: ({ report: { orders } }) => (
      <>
        <Money amountVnd={givenVnd(orders)} size="sm" />
        <Small>
          Mã ưu đãi <Money amountVnd={orders.voucherDiscountVnd} size="sm" /> · Hạng{' '}
          <Money amountVnd={orders.rankDiscountVnd} size="sm" /> · Phí giao{' '}
          <Money amountVnd={orders.shippingDiscountVnd} size="sm" />
        </Small>
      </>
    ),
  },
  {
    key: 'points',
    header: 'Điểm',
    className: 'whitespace-nowrap',
    render: ({ report: { points } }) => (
      <>
        Cộng {points.earned.toLocaleString('vi-VN')}, trừ lại {Math.abs(points.reversed).toLocaleString('vi-VN')}, đổi{' '}
        {points.redeemed.toLocaleString('vi-VN')}
        <Small>
          Dự phòng <Money amountVnd={points.reserveVnd} size="sm" />
        </Small>
      </>
    ),
  },
  {
    key: 'policy',
    header: 'Chính sách',
    className: 'whitespace-nowrap',
    render: ({ report: { policyVersion } }) => (policyVersion === null ? 'Mặc định' : `Phiên bản ${policyVersion}`),
  },
];

/** What the shop gave away each day, and what does not add up. The server checks the day before each night. */
export const Page = () => {
  const rows = useLoaderData<typeof loader>();
  const [search, setSearch] = useSearchParams();
  const pageContainer = useRef<HTMLElement>(null);
  const page = Math.max(1, Math.trunc(Number(search.get('page'))) || 1);
  const [latest] = rows;

  const showPage = (nextPage: number, replace = false): void => {
    setSearch(nextPage > 1 ? { page: String(nextPage) } : {}, { preventScrollReset: true, replace });
  };

  const pageSize = useTablePageSize(pageContainer, {
    page,
    layoutKey: Boolean(latest),
    onPageSizeChange: (nextPage) => {
      showPage(nextPage, true);
    },
  });
  const { items, pagination } = slicePage(rows, page, pageSize || PHONE_ROWS);
  return (
    <ListPage
      ref={pageContainer}
      isFitted
      title="Đối soát khuyến mãi"
      stats={
        latest ? (
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <StatCard
              label="Đã giảm"
              amountVnd={givenVnd(latest.report.orders)}
              detail={`Ngày ${dayText(latest.day)}`}
            />
            <StatCard
              label="Đơn có ưu đãi"
              value={`${latest.report.orders.withBenefits}/${latest.report.orders.orders}`}
              detail={`Ngày ${dayText(latest.day)}`}
            />
            <StatCard
              label="Điểm khách đang giữ"
              value={latest.report.points.availablePoints.toLocaleString('vi-VN')}
              detail={`${latest.report.points.membersInDebt} khách đang âm điểm`}
            />
            <StatCard
              label="Vấn đề"
              value={latest.problemCount}
              detail="Kỳ gần nhất"
              tone={latest.problemCount > 0 ? 'warning' : 'default'}
            />
          </div>
        ) : undefined
      }
    >
      <DataTable
        columns={COLUMNS}
        data={items}
        rowKey={({ id }) => id}
        emptyText="Chưa có kỳ đối soát nào. Kỳ đầu tiên chạy sau nửa đêm."
        pagination={pagination}
        onPageChange={(nextPage) => {
          showPage(nextPage);
        }}
        storageKey="admin-promotion-reconciliation"
        labels={{ tableRegion: 'Đối soát theo ngày', recordCount: (count) => `${count} ngày` }}
      />
    </ListPage>
  );
};
