import {
  Avatar,
  Button,
  DetailPage,
  formatDate,
  FormPageSection,
  formatVnd,
  Icon,
  Money,
  StatCard,
  StatusBadge,
} from '@mu/ui';
import { type ReactNode, useState } from 'react';
import { Link, type LoaderFunctionArgs, useLoaderData, useOutletContext } from 'react-router';
import { PersonCard } from '../../../components/display/person-card';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { HOLD_STATUSES, holdPath } from '../../holds/utils/hold';
import { orderCode, orderPath, STATUS_LABELS } from '../../orders/utils/order';
import { STATUS_LABELS as RETURN_LABELS, STATUS_LOOKS as RETURN_LOOKS } from '../../returns/utils/return';
import type { IAdminSession } from '../../session/utils/session';
import { AccessSection } from '../components/access-section';
import { CONTACT_LABELS } from '../utils/contact';
import { type Customer, customerName, ROLE_LABELS } from '../utils/customer';
import { PointsHistory } from '../components/points-history';
import { recordId } from '../../../lib/api/record-id';

export const loader = async ({ params }: LoaderFunctionArgs): Promise<Customer> =>
  bodyOf(
    await shopApi.GET('/api/v1/admin/users/{userId}/profile', {
      params: { path: { userId: recordId(params.userId) } },
    }),
  );

const SOURCE_LABELS: Readonly<Record<Customer['phones'][number]['sources'][number], string>> = {
  profile: 'Hồ sơ',
  order: 'Đơn hàng',
  address_book: 'Sổ địa chỉ',
  hold: 'Giữ hàng',
  contact: 'Biểu mẫu liên hệ',
};
const TIER_LABELS: Readonly<Record<string, string>> = {
  MEMBER: 'Thành viên',
  BRONZE: 'Đồng',
  SILVER: 'Bạc',
  GOLD: 'Vàng',
  PLATINUM: 'Bạch kim',
  EMERALD: 'Lục bảo',
  DIAMOND: 'Kim cương',
};
const tierLabel = (name: string): string => TIER_LABELS[name] ?? name;
const points = (count: number): string => count.toLocaleString('vi-VN');

interface IRow {
  readonly key: number | string;
  readonly text: ReactNode;
  readonly note: ReactNode;
  /** Opens the record itself. */
  readonly to?: string;
  /** At the end of the row: a state, a count. */
  readonly end?: ReactNode;
}

const RowsSection = ({
  title,
  rows,
  emptyText,
}: {
  readonly title: string;
  readonly rows: readonly IRow[];
  readonly emptyText: string;
}) => (
  <FormPageSection title={title}>
    {rows.length > 0 ? (
      <ul className="tiles text-sm">
        {rows.map(({ key, text, note, to, end }) => (
          <li key={key} className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <span className="min-w-0 flex-1 basis-40 wrap-anywhere">
              {to ? (
                <Link to={to} className="font-medium after:absolute after:inset-0 after:rounded-2xl">
                  {text}
                </Link>
              ) : (
                text
              )}
              <span className="mt-0.5 block text-xs text-mist-muted">{note}</span>
            </span>
            {end ? <span className="shrink-0">{end}</span> : null}
          </li>
        ))}
      </ul>
    ) : (
      <p className="text-sm text-mist-muted">{emptyText}</p>
    )}
  </FormPageSection>
);

const seenNote = ({ sources, uses, lastAt }: Customer['addresses'][number]): string =>
  `${sources.map((source) => SOURCE_LABELS[source]).join(', ')} · dùng ${uses} lần · gần nhất ${formatDate(lastAt)}`;

const benefitOf = ({ benefitType, fixedAmountVnd, discountPercent }: Customer['vouchers'][number]): string => {
  if (benefitType === 'freeship') return 'Miễn phí vận chuyển';
  return `Giảm ${fixedAmountVnd ? formatVnd(fixedAmountVnd) : `${discountPercent}%`}`;
};

const Stats = ({ stats, loyalty }: Pick<Customer, 'stats' | 'loyalty'>) => {
  const { tier, nextTier, available, lifetime } = loyalty;
  const next = nextTier ? ` · còn ${points(nextTier.points - lifetime)} điểm lên ${tierLabel(nextTier.name)}` : '';
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:*:last:col-span-2 xl:grid-cols-6 xl:*:col-span-2 xl:*:nth-last-[-n+2]:col-span-3">
      <StatCard
        label="Đơn hàng"
        value={stats.orders}
        detail={`${stats.open} đang xử lý · ${stats.cancelled} đã hủy`}
        iconName="orders"
      />
      <StatCard
        label="Đã giao"
        value={stats.delivered}
        detail={stats.lastDeliveredAt ? `Gần nhất ${formatDate(stats.lastDeliveredAt)}` : 'Chưa có đơn giao'}
        iconName="truck"
      />
      <StatCard label="Đã chi" amountVnd={stats.spentVnd} detail="Đơn đã giao" iconName="receipt" />
      <StatCard
        label="Trung bình mỗi đơn"
        {...(stats.averageOrderVnd === null ? { value: '—' } : { amountVnd: stats.averageOrderVnd })}
        detail={`Đã giảm ${formatVnd(stats.discountVnd)}`}
        iconName="chart"
      />
      <StatCard label="Hạng" value={tierLabel(tier.name)} detail={`${points(available)} điểm${next}`} iconName="star" />
    </div>
  );
};

/** As many orders as stand beside the other column; the rest is one press away. */
const ORDERS_AT_FIRST = 8;

const OrdersSection = ({ orders, total }: { readonly orders: Customer['orders']; readonly total: number }) => {
  const [isWhole, setIsWhole] = useState(false);
  const shown = isWhole ? orders : orders.slice(0, ORDERS_AT_FIRST);
  return (
    <FormPageSection
      title={`Đơn hàng (${total})`}
      description={total > orders.length ? `Hiển thị ${orders.length} đơn gần nhất.` : undefined}
    >
      {orders.length > 0 ? (
        <ul className="tiles text-sm">
          {shown.map(({ id, status, totalVnd, couponCode, createdAt, items }) => (
            <li key={id} className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <span className="min-w-0 flex-1 basis-60">
                <Link to={orderPath(id)} className="font-semibold after:absolute after:inset-0 after:rounded-2xl">
                  {orderCode(id)}
                </Link>{' '}
                <span className="text-mist-muted">· {formatDate(createdAt)}</span>
                <span className="mt-0.5 block wrap-anywhere">
                  {items.map(({ productName, quantity }) => `${productName} × ${quantity}`).join(', ')}
                </span>
                {couponCode ? <span className="mt-0.5 block text-xs text-mist-muted">Mã {couponCode}</span> : null}
              </span>
              <span className="flex flex-col items-start gap-1.5 sm:items-end">
                <Money amountVnd={totalVnd} className="font-semibold" />
                <StatusBadge status={status} label={STATUS_LABELS[status]} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-mist-muted">Chưa có đơn nào.</p>
      )}
      {shown.length < orders.length ? (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setIsWhole(true);
          }}
        >
          Hiện cả {orders.length} đơn
        </Button>
      ) : null}
    </FormPageSection>
  );
};

/** Everything the shop knows about one customer. */
export const Page = () => {
  const customer = useLoaderData<typeof loader>();
  const { account, stats, orders, topProducts, phones, addresses, loyalty, vouchers, holds, returns, messages } =
    customer;
  const { isOwner, id: ownId } = useOutletContext<IAdminSession>();
  const name = customerName(account);
  const facts = [
    `#${account.id}`,
    ROLE_LABELS[account.role],
    `Đăng ký ${formatDate(account.createdAt)}`,
    ...(account.isGoogleLinked ? ['Đăng nhập Google'] : []),
    ...(account.gender ? [account.gender === 'M' ? 'Nam' : 'Nữ'] : []),
    ...(account.birthDate ? [`Sinh ${account.birthDate.split('-').reverse().join('/')}`] : []),
  ];

  return (
    <DetailPage
      backAction={
        <Button asChild variant="ghost" size="sm">
          <Link to="/customers">
            <Icon name="chevron-left" size={16} />
            Danh sách khách hàng
          </Link>
        </Button>
      }
      title={
        <span className="inline-flex items-center gap-3">
          <Avatar name={name} src={account.avatar ?? undefined} />
          {name}
        </span>
      }
      subtitle={facts.join(' · ')}
      status={
        <StatusBadge
          status={account.isActive ? 'active' : 'danger'}
          label={account.isActive ? 'Đang hoạt động' : 'Đã khóa'}
        />
      }
      asideAriaLabel="Liên hệ và điểm"
      aside={
        <>
          <PersonCard
            title="Liên hệ"
            name={name}
            role={`Hạng ${tierLabel(loyalty.tier.name)} · ${points(loyalty.available)} điểm`}
            phone={account.phone}
            email={account.email}
            address={account.address}
          >
            {stats.wishlist > 0 ? (
              <p className="text-sm text-mist-muted">Đang theo dõi {stats.wishlist} sản phẩm</p>
            ) : null}
          </PersonCard>
          {isOwner && account.role !== 'USER' ? (
            <AccessSection key={account.id} account={account} isOwn={account.id === ownId} />
          ) : null}
          <RowsSection
            title="Số điện thoại"
            emptyText="Chưa có số điện thoại nào."
            rows={phones.map((phone) => ({
              key: phone.value,
              text: (
                <>
                  <a href={`tel:${phone.value}`} className="font-medium underline">
                    {phone.value}
                  </a>
                  {phone.names.length > 0 ? <span className="block">Người nhận: {phone.names.join(', ')}</span> : null}
                </>
              ),
              note: seenNote(phone),
            }))}
          />
          <RowsSection
            title="Địa chỉ"
            emptyText="Chưa có địa chỉ nào."
            rows={addresses.map((address) => ({ key: address.value, text: address.value, note: seenNote(address) }))}
          />
          <FormPageSection
            title="Lịch sử điểm"
            description={`${points(loyalty.available)} điểm dùng được · ${points(loyalty.lifetime)} điểm xét hạng`}
          >
            {loyalty.history.length > 0 ? (
              <PointsHistory entries={loyalty.history} />
            ) : (
              <p className="text-sm text-mist-muted">Khách chưa có điểm nào.</p>
            )}
          </FormPageSection>
          <RowsSection
            title="Mã ưu đãi riêng"
            emptyText="Không có mã riêng."
            rows={vouchers.map((voucher) => ({
              key: voucher.code,
              text: (
                <>
                  <span className="font-medium">{voucher.code}</span> · {voucher.title}
                </>
              ),
              note: `${benefitOf(voucher)} · hạn dùng ${formatDate(voucher.expiresAt)}`,
            }))}
          />
        </>
      }
      asideClassName="lg:static"
    >
      <Stats stats={stats} loyalty={loyalty} />
      <OrdersSection orders={orders} total={stats.orders} />
      <RowsSection
        title="Sản phẩm đã mua"
        emptyText="Chưa có sản phẩm nào."
        rows={topProducts.map(({ productId, name: productName, quantity }) => ({
          key: productId,
          to: `/products/${productId}`,
          text: productName,
          note: `Số lượng ${quantity}`,
        }))}
      />
      <RowsSection
        title="Giữ hàng"
        emptyText="Khách chưa có lượt giữ hàng nào."
        rows={holds.map(({ id, productName, status, paidVnd, totalVnd, createdAt }) => ({
          key: id,
          to: holdPath(id),
          text: `H${id} · ${productName}`,
          end: <StatusBadge status={HOLD_STATUSES[status].look} label={HOLD_STATUSES[status].label} />,
          note: `Đã trả ${formatVnd(paidVnd)} / ${formatVnd(totalVnd)} · ${formatDate(createdAt)}`,
        }))}
      />
      <RowsSection
        title={`Trả hàng và hỗ trợ (${stats.returns})`}
        emptyText="Khách chưa có yêu cầu trả hàng và hỗ trợ nào."
        rows={returns.map(({ id, orderId, status, createdAt }) => ({
          key: id,
          to: `/returns/${id}`,
          text: `Yêu cầu #${id} cho ${orderCode(orderId)}`,
          end: <StatusBadge status={RETURN_LOOKS[status]} label={RETURN_LABELS[status]} />,
          note: formatDate(createdAt),
        }))}
      />
      <RowsSection
        title="Tin nhắn liên hệ"
        emptyText="Khách chưa gửi tin nhắn nào."
        rows={messages.map(({ id, message, status, createdAt }) => ({
          key: id,
          text: <span className="wrap-anywhere whitespace-pre-line">{message}</span>,
          note: `${CONTACT_LABELS[status]} · ${formatDate(createdAt)}`,
        }))}
      />
    </DetailPage>
  );
};
