'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Link from '@/i18n/navigation';
import Breadcrumb from '@/components/Breadcrumbs/Breadcrumb';
import OrderStatusBadge from '@/components/OrderStatusBadge';
import UserApi from '@/core/client/api/User';
import { formatVND } from '@/shared/server/utils/utils';
import type { ContactSource, CustomerProfile } from '@/shared/types/customer-profile';
import type { OrderStatus } from '@/shared/types/order';
import PointsHistory from '@/core/client/features/loyalty/PointsHistory';

const SOURCES: Record<ContactSource, string> = {
  profile: 'Hồ sơ',
  order: 'Đơn hàng',
  address_book: 'Sổ địa chỉ',
  reservation: 'Giữ hàng',
  contact: 'Form liên hệ',
};
const ROLES = { USER: 'Khách hàng', STAFF: 'Nhân viên', ADMIN: 'Quản trị viên' } as const;
const RESERVATION_STATUS: Record<string, string> = {
  awaiting_payment: 'Chờ thanh toán',
  holding: 'Đang giữ',
  fully_paid: 'Đã trả đủ',
  PAID_IN_FULL: 'Đã trả đủ',
  delivery_requested: 'Chờ giao',
  fulfilling: 'Đang giao',
  completed: 'Đã chuyển đơn',
  expired: 'Hết hạn',
  cancelled: 'Đã huỷ',
  cancel_requested: 'Chờ huỷ',
};
const RETURN_STATUS: Record<string, string> = {
  REQUESTED: 'Đã yêu cầu',
  RECEIVED: 'Đã nhận hàng',
  REJECTED: 'Từ chối',
};
const MESSAGE_STATUS: Record<string, string> = { NEW: 'Mới', HANDLED: 'Đã xử lý' };

const day = (value: string | null | undefined) => (value ? new Date(value).toLocaleDateString('vi-VN') : '—');
const money = (value: number | null | undefined) =>
  value === null || value === undefined ? '—' : formatVND(value, 'vi');

function Panel({ title, children, empty }: { title: string; children?: React.ReactNode; empty?: string | false }) {
  return (
    <section className="mu-panel space-y-3 p-5">
      <h2 className="text-base font-semibold">{title}</h2>
      {empty ? <p className="mu-note text-sm">{empty}</p> : children}
    </section>
  );
}

// One customer for the admin: who they are, every phone and address the shop has seen them use (with where it came
// from), what they bought, their tier, codes, holds, returns and messages.
export default function CustomerDetail() {
  const { id } = useParams<{ id: string }>();
  const tiers = useTranslations('tiers');
  const [profile, setProfile] = useState<CustomerProfile | null>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    UserApi.profile(Number(id)).then((value) => {
      if (cancelled) return;
      if (value === undefined) setFailed(true);
      else setProfile(value);
    });
    return () => {
      cancelled = true;
    };
  }, [id, attempt]);

  if (failed)
    return (
      <div className="admin-load-error" role="alert">
        Không tải được thông tin khách hàng. <button onClick={() => setAttempt((value) => value + 1)}>Thử lại</button>
      </div>
    );
  if (profile === undefined)
    return (
      <p className="mu-note p-8" role="status">
        Đang tải…
      </p>
    );
  if (profile === null)
    return (
      <section className="mu-panel p-8">
        <p>Không tìm thấy khách hàng.</p>
        <Link href="/admin/customers" className="underline">
          Về danh sách khách hàng
        </Link>
      </section>
    );

  const { account, stats, loyalty } = profile;
  const name = [account.lastName, account.firstName].filter(Boolean).join(' ') || account.email;
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(-2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  const kpis = [
    {
      label: 'Đơn hàng',
      value: stats.orders.toLocaleString('vi-VN'),
      hint: `${stats.open} đang xử lý · ${stats.cancelled} đã huỷ`,
    },
    {
      label: 'Đơn đã giao',
      value: stats.delivered.toLocaleString('vi-VN'),
      hint: `Gần nhất ${day(stats.lastDeliveredAt ?? null)}`,
    },
    { label: 'Tổng chi tiêu', value: money(stats.spentVnd), hint: 'Tổng tiền các đơn đã giao' },
    {
      label: 'Giá trị đơn trung bình',
      value: money(stats.averageOrderVnd),
      hint: `Đã được giảm ${money(stats.discountVnd)}`,
    },
    {
      label: 'Hạng thành viên',
      value: tiers(loyalty.tier),
      hint: `${loyalty.points.toLocaleString('vi-VN')} điểm${loyalty.nextTier ? ` · còn ${(loyalty.nextTier.points - loyalty.lifetime).toLocaleString('vi-VN')} điểm lên ${tiers(loyalty.nextTier.name)}` : ''}`,
    },
  ];

  return (
    <div className="customer-detail space-y-6">
      <Breadcrumb pageName={`Khách hàng ${name}`} />
      <Link href="/admin/customers" className="mu-note inline-block text-sm underline underline-offset-4">
        ← Danh sách khách hàng
      </Link>

      <section className="mu-panel flex flex-wrap items-center gap-5 p-5">
        {account.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={account.avatar} alt="" className="h-16 w-16 rounded-full object-cover" />
        ) : (
          <span
            aria-hidden="true"
            className="flex h-16 w-16 items-center justify-center rounded-full bg-gray-2 text-xl font-semibold dark:bg-meta-4"
          >
            {initials}
          </span>
        )}
        <div className="min-w-0 flex-1 space-y-1">
          <h2 className="text-xl font-semibold">{name}</h2>
          <p className="mu-note text-sm">
            #{account.id} · {ROLES[account.role]} · Đăng ký {day(account.createdAt)}
            {account.googleLinked ? ' · Đăng nhập Google' : ''}
            {account.gender ? ` · ${account.gender === 'M' ? 'Nam' : 'Nữ'}` : ''}
          </p>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <a href={`mailto:${account.email}`} className="underline underline-offset-4">
              {account.email}
            </a>
            {account.phone ? (
              <a href={`tel:${account.phone}`} className="underline underline-offset-4">
                {account.phone}
              </a>
            ) : (
              <span className="mu-note">Chưa có số điện thoại</span>
            )}
          </p>
          {account.address && <p className="text-sm">{account.address}</p>}
        </div>
        <span className={`list-status-chip ${account.isActive ? 'is-positive' : 'is-muted'}`}>
          {account.isActive ? 'Đang hoạt động' : 'Đã khoá'}
        </span>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {kpis.map((kpi) => (
          <section key={kpi.label} className="mu-panel space-y-1 p-4">
            <p className="mu-note text-sm">{kpi.label}</p>
            <p className="text-xl font-semibold tabular-nums">{kpi.value}</p>
            <p className="mu-note text-xs">{kpi.hint}</p>
          </section>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Panel title={`Đơn hàng (${stats.orders})`} empty={!profile.orders.length && 'Khách chưa có đơn hàng.'}>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="mu-note border-b border-stroke dark:border-strokedark">
                    <th className="py-2 pr-3 font-medium">Đơn</th>
                    <th className="py-2 pr-3 font-medium">Ngày đặt</th>
                    <th className="py-2 pr-3 font-medium">Sản phẩm</th>
                    <th className="py-2 pr-3 text-right font-medium">Tổng tiền</th>
                    <th className="py-2 font-medium">Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {profile.orders.map((order) => (
                    <tr key={order.id} className="border-b border-stroke align-top dark:border-strokedark">
                      <td className="py-2 pr-3">
                        <Link href={`/admin/orders/${order.id}`} className="font-medium underline underline-offset-4">
                          #{order.id}
                        </Link>
                      </td>
                      <td className="py-2 pr-3 whitespace-nowrap">{day(order.createdAt)}</td>
                      <td className="py-2 pr-3">
                        {order.items.map((item) => `${item.name} × ${item.quantity}`).join(', ')}
                        {order.couponCode && <span className="mu-note block text-xs">Mã {order.couponCode}</span>}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums whitespace-nowrap">{money(order.total)}</td>
                      <td className="py-2">
                        <OrderStatusBadge status={order.status as OrderStatus} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {stats.orders > profile.orders.length && (
              <p className="mu-note text-xs">Hiển thị {profile.orders.length} đơn gần nhất.</p>
            )}
          </Panel>

          <Panel title="Sản phẩm đã mua" empty={!profile.topProducts.length && 'Chưa có sản phẩm nào.'}>
            <ul className="space-y-1 text-sm">
              {profile.topProducts.map((product) => (
                <li key={product.productId} className="flex justify-between gap-3">
                  <Link href={`/admin/products/${product.productId}`} className="underline underline-offset-4">
                    {product.name}
                  </Link>
                  <span className="tabular-nums">× {product.quantity}</span>
                </li>
              ))}
            </ul>
          </Panel>

          {(profile.reservations.length > 0 || profile.returns.length > 0) && (
            <div className="grid gap-6 md:grid-cols-2">
              <Panel title="Giữ hàng" empty={!profile.reservations.length && 'Không có.'}>
                <ul className="space-y-2 text-sm">
                  {profile.reservations.map((row) => (
                    <li key={row.id}>
                      <Link href={`/admin/reservations`} className="underline underline-offset-4">
                        #{row.id} {row.productName}
                      </Link>
                      <span className="mu-note block text-xs">
                        {RESERVATION_STATUS[row.status] ?? row.status} · đã trả {money(row.paidVnd)} /{' '}
                        {money(row.totalVnd)} · {day(row.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              </Panel>
              <Panel title={`Đổi trả (${stats.returns})`} empty={!profile.returns.length && 'Không có.'}>
                <ul className="space-y-2 text-sm">
                  {profile.returns.map((row) => (
                    <li key={row.id}>
                      Yêu cầu #{row.id} cho{' '}
                      <Link href={`/admin/orders/${row.orderId}`} className="underline underline-offset-4">
                        đơn #{row.orderId}
                      </Link>
                      <span className="mu-note block text-xs">
                        {RETURN_STATUS[row.status] ?? row.status} · {day(row.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              </Panel>
            </div>
          )}
        </div>

        <div className="space-y-6">
          <Panel title="Số điện thoại" empty={!profile.phones.length && 'Chưa thu thập được số điện thoại nào.'}>
            <ul className="space-y-3 text-sm">
              {profile.phones.map((phone) => (
                <li key={phone.value}>
                  <a href={`tel:${phone.value}`} className="font-medium tabular-nums underline underline-offset-4">
                    {phone.value}
                  </a>
                  {phone.names.length > 0 && <span className="block">Người nhận: {phone.names.join(', ')}</span>}
                  <span className="mu-note block text-xs">
                    {phone.sources.map((source) => SOURCES[source]).join(', ')} · dùng {phone.uses} lần · gần nhất{' '}
                    {day(phone.lastAt)}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Địa chỉ" empty={!profile.addresses.length && 'Chưa thu thập được địa chỉ nào.'}>
            <ul className="space-y-3 text-sm">
              {profile.addresses.map((address) => (
                <li key={address.value}>
                  <span>{address.value}</span>
                  <span className="mu-note block text-xs">
                    {address.sources.map((source) => SOURCES[source]).join(', ')} · dùng {address.uses} lần · gần nhất{' '}
                    {day(address.lastAt)}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel
            title={`Lịch sử điểm · ${loyalty.points.toLocaleString('vi-VN')} điểm khả dụng`}
            empty={!loyalty.history.length && 'Khách chưa có điểm nào.'}
          >
            <p className="mu-note text-xs">
              Điểm xét hạng {loyalty.lifetime.toLocaleString('vi-VN')}
              {loyalty.nextTier
                ? ` · còn ${(loyalty.nextTier.points - loyalty.lifetime).toLocaleString('vi-VN')} điểm lên ${tiers(loyalty.nextTier.name)}`
                : ''}
              {loyalty.entries > loyalty.history.length ? ` · ${loyalty.history.length} dòng gần nhất` : ''}
            </p>
            <PointsHistory entries={loyalty.history} admin />
          </Panel>

          <Panel title="Mã ưu đãi đang có" empty={!profile.vouchers.length && 'Không có mã riêng.'}>
            <ul className="space-y-2 text-sm">
              {profile.vouchers.map((voucher) => (
                <li key={voucher.code}>
                  <span className="font-medium">{voucher.code}</span> · {voucher.title}
                  <span className="mu-note block text-xs">
                    {voucher.benefitType === 'freeship'
                      ? 'Miễn phí vận chuyển'
                      : voucher.fixedAmountVnd
                        ? `Giảm ${money(voucher.fixedAmountVnd)}`
                        : `Giảm ${voucher.discountPercent}%`}{' '}
                    · HSD {day(voucher.expiresAt)}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Tin nhắn liên hệ" empty={!profile.messages.length && 'Khách chưa gửi tin nhắn nào.'}>
            <ul className="space-y-3 text-sm">
              {profile.messages.map((message) => (
                <li key={message.id}>
                  <p className="line-clamp-3">{message.message}</p>
                  <span className="mu-note block text-xs">
                    {MESSAGE_STATUS[message.status] ?? message.status} · {day(message.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
            <Link href="/admin/contacts" className="text-sm underline underline-offset-4">
              Mở hộp thư liên hệ
            </Link>
          </Panel>

          <p className="mu-note text-xs">
            Số điện thoại và địa chỉ được tự động thu thập từ đơn hàng, sổ địa chỉ, giữ hàng và form liên hệ của khách.
            Hồ sơ khách chỉ được điền khi khách chưa tự nhập.
            {stats.wishlist > 0 ? ` Khách đang theo dõi ${stats.wishlist} sản phẩm.` : ''}
          </p>
        </div>
      </div>
    </div>
  );
}
