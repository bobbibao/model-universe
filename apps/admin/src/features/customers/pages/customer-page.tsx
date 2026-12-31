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
import type { ReactNode } from 'react';
import { Link, type LoaderFunctionArgs, useLoaderData, useOutletContext } from 'react-router';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import { HOLD_STATUSES, holdPath } from '../../holds/utils/hold';
import { orderCode, orderPath, STATUS_LABELS } from '../../orders/utils/order';
import { STATUS_LABELS as RETURN_LABELS } from '../../returns/utils/return';
import type { IAdminSession } from '../../session/utils/session';
import { AccessSection } from '../components/access-section';
import { CONTACT_LABELS } from '../utils/contact';
import { type Customer, customerName, ROLE_LABELS } from '../utils/customer';
import { PointsHistory } from '../components/points-history';

export const loader = async ({ params }: LoaderFunctionArgs): Promise<Customer> =>
  bodyOf(
    await shopApi.GET('/api/v1/admin/users/{userId}/profile', { params: { path: { userId: Number(params.userId) } } }),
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
      <ul className="flex flex-col gap-3 text-sm">
        {rows.map(({ key, text, note }) => (
          <li key={key} className="wrap-anywhere">
            {text}
            <span className="block text-xs text-muted dark:text-bodydark">{note}</span>
          </li>
        ))}
      </ul>
    ) : (
      <p className="text-sm text-muted dark:text-bodydark">{emptyText}</p>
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
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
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
      />
      <StatCard label="Hạng" value={tierLabel(tier.name)} detail={`${points(available)} điểm${next}`} iconName="star" />
    </div>
  );
};

const OrdersSection = ({ orders, total }: { readonly orders: Customer['orders']; readonly total: number }) => (
  <FormPageSection
    title={`Đơn hàng (${total})`}
    description={total > orders.length ? `Hiển thị ${orders.length} đơn gần nhất.` : undefined}
  >
    {orders.length > 0 ? (
      <ul className="flex flex-col divide-y divide-line text-sm dark:divide-strokedark">
        {orders.map(({ id, status, totalVnd, couponCode, createdAt, items }) => (
          <li key={id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0">
            <span className="min-w-0 flex-1 basis-60">
              <Link to={orderPath(id)} className="font-medium underline">
                {orderCode(id)}
              </Link>{' '}
              · {formatDate(createdAt)}
              <span className="block wrap-anywhere">
                {items.map(({ productName, quantity }) => `${productName} × ${quantity}`).join(', ')}
              </span>
              {couponCode ? <span className="block text-xs text-muted dark:text-bodydark">Mã {couponCode}</span> : null}
            </span>
            <span className="sm:text-right">
              <Money amountVnd={totalVnd} size="sm" />
              <span className="block">{STATUS_LABELS[status]}</span>
            </span>
          </li>
        ))}
      </ul>
    ) : (
      <p className="text-sm text-muted dark:text-bodydark">Chưa có đơn nào.</p>
    )}
  </FormPageSection>
);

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
      meta={
        <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm wrap-anywhere">
          <a href={`mailto:${account.email}`} className="underline">
            {account.email}
          </a>
          {account.phone ? (
            <a href={`tel:${account.phone}`} className="underline">
              {account.phone}
            </a>
          ) : null}
          {account.address ? <span>{account.address}</span> : null}
          {stats.wishlist > 0 ? <span>Đang theo dõi {stats.wishlist} sản phẩm</span> : null}
        </span>
      }
      asideAriaLabel="Liên hệ và điểm"
      aside={
        <div className="flex flex-col gap-4">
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
              <p className="text-sm text-muted dark:text-bodydark">Khách chưa có điểm nào.</p>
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
        </div>
      }
    >
      <Stats stats={stats} loyalty={loyalty} />
      <OrdersSection orders={orders} total={stats.orders} />
      <RowsSection
        title="Sản phẩm đã mua"
        emptyText="Chưa có sản phẩm nào."
        rows={topProducts.map(({ productId, name: productName, quantity }) => ({
          key: productId,
          text: (
            <Link to={`/products/${productId}`} className="underline">
              {productName}
            </Link>
          ),
          note: `Số lượng ${quantity}`,
        }))}
      />
      <RowsSection
        title="Giữ hàng"
        emptyText="Khách chưa có lượt giữ hàng nào."
        rows={holds.map(({ id, productName, status, paidVnd, totalVnd, createdAt }) => ({
          key: id,
          text: (
            <>
              <Link to={holdPath(id)} className="underline">
                H{id}
              </Link>{' '}
              {productName}
            </>
          ),
          note: `${HOLD_STATUSES[status].label} · đã trả ${formatVnd(paidVnd)} / ${formatVnd(totalVnd)} · ${formatDate(createdAt)}`,
        }))}
      />
      <RowsSection
        title={`Trả hàng và hỗ trợ (${stats.returns})`}
        emptyText="Khách chưa có yêu cầu trả hàng và hỗ trợ nào."
        rows={returns.map(({ id, orderId, status, createdAt }) => ({
          key: id,
          text: (
            <>
              <Link to={`/returns/${id}`} className="underline">
                Yêu cầu #{id}
              </Link>{' '}
              cho {orderCode(orderId)}
            </>
          ),
          note: `${RETURN_LABELS[status]} · ${formatDate(createdAt)}`,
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
