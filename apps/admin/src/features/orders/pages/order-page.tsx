import { Avatar, Button, DetailPage, formatDateTime, FormPageSection, formatVnd, Icon, Image, Money } from '@mu/ui';
import { Link, type LoaderFunctionArgs, useLoaderData, useOutletContext, useRevalidator } from 'react-router';
import { CopyButton } from '../../../components/feedback/copy-button';
import { RefundSection } from '../../refunds/components/refund-section';
import { SaleRefundSection } from '../../refunds/components/sale-refund-section';
import { type IAdminSession, mayManageRefunds } from '../../session/utils/session';
import { loadDelivery } from '../../shipping/utils/delivery';
import { DeliverySection } from '../../shipping/components/delivery-section';
import { loadMessages, MessagesSection } from '../components/messages-section';
import { MoneySection } from '../components/money-section';
import { OrderProgress } from '../components/order-progress';
import { CHANNEL_LABELS, loadOrder, type Order, orderCode } from '../utils/order';
import { OrderStateBadge } from '../components/order-status';
import { OrderTotal } from '../components/order-total';
import { ProcessSection } from '../components/process-section';
import { VisitSection } from '../components/visit-section';

export const loader = async ({ params }: LoaderFunctionArgs) => {
  const orderId = Number(params.orderId);
  const [order, delivery, messages] = await Promise.all([
    loadOrder(orderId),
    loadDelivery(orderId),
    loadMessages(orderId),
  ]);
  return { order, delivery, messages };
};

const Items = ({ order }: { readonly order: Order }) => {
  const count = order.items.reduce((sum, { quantity }) => sum + quantity, 0);
  const amounts: readonly { readonly label: string; readonly amountVnd: number }[] = [
    { label: 'Tiền hàng', amountVnd: order.subtotalVnd },
    { label: 'Giảm giá', amountVnd: -order.discountVnd },
    { label: 'Phí vận chuyển', amountVnd: order.shippingFeeVnd },
    { label: 'Giảm phí vận chuyển', amountVnd: -order.shippingDiscountVnd },
    { label: 'Phí hủy', amountVnd: order.cancellationFeeVnd },
  ];
  const codes = [order.couponCode, order.freeshipCode].filter((code) => code !== null);
  return (
    <FormPageSection title="Hàng trong đơn" description={`${count} sản phẩm`}>
      <ul className="space-y-2">
        {order.items.map(({ id, productId, productName, imageUrl, quantity, unitPriceVnd }) => (
          <li
            key={id}
            className="flex items-center gap-4 rounded-2xl bg-mist-veil p-3 transition-colors duration-200 hover:bg-mist-fill"
          >
            <Image
              src={imageUrl}
              alt=""
              fit="contain"
              className="size-full"
              containerClassName="size-16 shrink-0 rounded-control bg-mist-bright"
            />
            <div className="min-w-0 grow">
              <Link to={`/products/${productId}`} className="text-sm font-semibold wrap-anywhere hover:underline">
                {productName}
              </Link>
              <p className="mt-1 text-sm text-mist-muted tabular-nums">
                {formatVnd(unitPriceVnd)} × {quantity}
              </p>
            </div>
            <Money amountVnd={unitPriceVnd * quantity} className="shrink-0 font-semibold" />
          </li>
        ))}
        {order.gifts.map(({ giftId, imageUrl, name, quantity }) => (
          <li key={`gift ${giftId}`} className="flex items-center gap-4 rounded-2xl bg-mist-veil p-3">
            <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-control bg-mist-good text-mist-good-ink">
              {imageUrl ? (
                <Image
                  src={imageUrl}
                  alt=""
                  fit="contain"
                  className="size-full"
                  containerClassName="size-full bg-mist-bright"
                />
              ) : (
                <Icon name="gift" size={24} />
              )}
            </span>
            <div className="min-w-0 grow">
              <p className="text-sm font-semibold wrap-anywhere">{name}</p>
              <p className="mt-1 text-sm text-mist-muted">Quà tặng × {quantity}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4 pt-2">
        <div className="min-w-0 space-y-2 text-sm">
          {codes.length > 0 ? (
            <>
              <p className="text-mist-muted">Mã đã dùng</p>
              <p className="flex flex-wrap gap-1.5">
                {codes.map((code) => (
                  <span
                    key={code}
                    className="inline-flex items-center gap-1.5 rounded-full bg-mist-fill px-3 py-1 text-xs font-semibold"
                  >
                    <Icon name="ticket" size={14} />
                    {code}
                  </span>
                ))}
              </p>
            </>
          ) : null}
        </div>
        <dl className="ml-auto w-full space-y-2.5 text-sm sm:w-80">
          {amounts
            .filter(({ amountVnd }) => amountVnd !== 0)
            .map(({ label, amountVnd }) => (
              <div key={label} className="flex justify-between gap-4">
                <dt className="text-mist-muted">{label}</dt>
                <dd>
                  <Money amountVnd={amountVnd} />
                </dd>
              </div>
            ))}
          <div className="flex items-baseline justify-between gap-4 border-t border-mist-line pt-3 font-semibold">
            <dt>Tổng đơn</dt>
            <dd>
              <Money amountVnd={order.totalVnd} size="lg" />
            </dd>
          </div>
        </dl>
      </div>
    </FormPageSection>
  );
};

const SALE_PAYMENTS = { CASH: 'Tiền mặt', BANK_TRANSFER: 'Chuyển khoản', UNPAID: 'Thu khi giao' } as const;
const SALE_DELIVERIES = { HANDOVER: 'Bàn giao ngay tại cửa hàng', DELIVERY: 'Giao hàng thủ công' } as const;

const Recipient = ({ order, isAdmin }: { readonly order: Order; readonly isAdmin: boolean }) => {
  const place = [order.address, order.ward, order.district, order.city].filter(Boolean).join(', ');
  const facts: readonly (readonly [string, string | null | undefined | 0])[] = [
    ['Kênh bán', CHANNEL_LABELS[order.salesChannel]],
    ['Giao nhận', order.directSale && SALE_DELIVERIES[order.directSale.fulfillment]],
    ['Tiền thực nhận', order.directSale && SALE_PAYMENTS[order.directSale.payment]],
    ['Người lập đơn', order.createdByUserId && `Tài khoản #${order.createdByUserId}`],
  ];
  return (
    <FormPageSection title="Khách hàng">
      <div className="flex items-center gap-4">
        <Avatar size="lg" tone="mist" name={order.recipientName} aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-semibold wrap-anywhere">
            {isAdmin && order.userId !== null ? (
              <Link to={`/customers/${order.userId}`} className="hover:underline">
                {order.recipientName}
              </Link>
            ) : (
              order.recipientName
            )}
          </p>
          <p className="text-sm text-mist-muted">Người nhận</p>
        </div>
      </div>
      <div className="flex items-center gap-3 rounded-2xl bg-mist-veil py-1 pr-2 pl-4 text-sm">
        <Icon name="phone" size={18} className="shrink-0 text-mist-steel" />
        <a
          href={`tel:${order.phone}`}
          className="inline-flex min-h-11 min-w-0 grow items-center font-medium tabular-nums hover:underline"
        >
          {order.phone}
        </a>
        <CopyButton name="số điện thoại" text={order.phone} />
      </div>
      {place ? (
        <div className="flex items-center gap-3 rounded-2xl bg-mist-veil py-2 pr-2 pl-4 text-sm">
          <Icon name="pin" size={18} className="shrink-0 text-mist-steel" />
          <p className="min-w-0 grow font-medium wrap-anywhere">{place}</p>
          <CopyButton name="địa chỉ" text={place} />
        </div>
      ) : null}
      {order.note ? (
        <div className="flex gap-3 rounded-2xl bg-mist-deep/60 px-4 py-3 text-sm">
          <Icon name="chat" size={18} className="mt-0.5 shrink-0 text-mist-steel" />
          <div className="min-w-0">
            <p className="text-mist-muted">Lời nhắn của khách</p>
            <p className="mt-0.5 font-medium wrap-anywhere whitespace-pre-line">{order.note}</p>
          </div>
        </div>
      ) : null}
      <dl className="flex flex-wrap gap-x-10 gap-y-3 text-sm">
        {facts.map(([label, value]) =>
          value ? (
            <div key={label} className="min-w-0">
              <dt className="text-mist-muted">{label}</dt>
              <dd className="font-medium wrap-anywhere">{value}</dd>
            </div>
          ) : null,
        )}
      </dl>
    </FormPageSection>
  );
};

export const Page = () => {
  const { order, delivery, messages } = useLoaderData<typeof loader>();
  const session = useOutletContext<IAdminSession>();
  const { revalidate } = useRevalidator();
  const isAdmin = session.role === 'ADMIN';
  const work = { order, onChanged: revalidate };
  const hasMoneyWork =
    Boolean(order.paymentPlan) ||
    order.transfers.length > 0 ||
    (order.status === 'DELIVERED' && order.paymentStatus === 'PENDING' && order.outstandingVnd > 0);

  return (
    <DetailPage
      key={order.id}
      backAction={
        <Button asChild variant="ghost" size="sm">
          <Link to="/orders">
            <Icon name="chevron-left" size={16} />
            Đơn hàng
          </Link>
        </Button>
      }
      title={`Đơn ${orderCode(order.id)}`}
      status={<OrderStateBadge order={order} />}
      subtitle={`Đặt lúc ${formatDateTime(order.createdAt)} · cập nhật ${formatDateTime(order.updatedAt)}`}
      meta={<OrderProgress order={order} />}
      // With a form of a refund in it, it may be higher than the window: it then goes along with the page.
      asideClassName={order.status === 'PROCESSING' || order.status === 'SHIPPED' ? undefined : 'lg:static'}
      aside={
        <>
          <OrderTotal order={order} />
          <ProcessSection {...work} canCancel={isAdmin} />
          {isAdmin && order.status === 'CANCELLED' && order.prepaidVnd > 0 ? (
            <RefundSection
              kind="order"
              id={order.id}
              refundableVnd={order.refundableVnd}
              canManage={mayManageRefunds(session)}
              onRequested={revalidate}
            />
          ) : null}
          {isAdmin && order.status === 'DELIVERED' ? <SaleRefundSection order={order} onRecorded={revalidate} /> : null}
          <Recipient order={order} isAdmin={isAdmin} />
        </>
      }
      asideAriaLabel="Xử lý đơn"
    >
      <Items order={order} />
      {hasMoneyWork ? <MoneySection {...work} canRecord={isAdmin} /> : null}
      {order.fulfillmentMethod === 'COURIER_COD' ? (
        <DeliverySection {...work} delivery={delivery} canManage={isAdmin} />
      ) : null}
      <VisitSection {...work} />
      <MessagesSection messages={messages} canRetry={isAdmin} onChanged={revalidate} />
    </DetailPage>
  );
};
