import { Button, DetailPage, formatDateTime, FormPageSection, Icon, Image, Money } from '@mu/ui';
import type { ReactNode } from 'react';
import { Link, type LoaderFunctionArgs, useLoaderData, useOutletContext, useRevalidator } from 'react-router';
import { CopyButton } from '../../../components/feedback/copy-button';
import { RefundSection } from '../../refunds/components/refund-section';
import { SaleRefundSection } from '../../refunds/components/sale-refund-section';
import { type IAdminSession, mayManageRefunds } from '../../session/utils/session';
import { loadDelivery } from '../../shipping/utils/delivery';
import { DeliverySection } from '../../shipping/components/delivery-section';
import { loadMessages, MessagesSection } from '../components/messages-section';
import { MoneySection } from '../components/money-section';
import { CHANNEL_LABELS, loadOrder, type Order, orderCode } from '../utils/order';
import { OrderStateBadge } from '../components/order-status';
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
  const amounts: readonly { readonly label: string; readonly amountVnd: number }[] = [
    { label: 'Tiền hàng', amountVnd: order.subtotalVnd },
    { label: 'Giảm giá', amountVnd: -order.discountVnd },
    { label: 'Phí vận chuyển', amountVnd: order.shippingFeeVnd },
    { label: 'Giảm phí vận chuyển', amountVnd: -order.shippingDiscountVnd },
    { label: 'Phí hủy', amountVnd: order.cancellationFeeVnd },
  ];
  return (
    <FormPageSection title="Hàng trong đơn">
      <ul className="divide-y divide-ivory-line text-sm dark:divide-strokedark">
        {order.items.map(({ id, productId, productName, imageUrl, quantity, unitPriceVnd }) => (
          <li key={id} className="flex items-center gap-3 py-3 first:pt-0">
            <Image
              src={imageUrl}
              alt=""
              fit="contain"
              className="size-full"
              containerClassName="size-14 shrink-0 rounded-control bg-fill"
            />
            <Link to={`/products/${productId}`} className="min-w-0 grow font-medium wrap-anywhere hover:underline">
              {productName}
            </Link>
            <span className="shrink-0 text-right tabular-nums">
              <Money amountVnd={unitPriceVnd} size="sm" />
              <span className="block text-muted dark:text-bodydark">× {quantity}</span>
            </span>
          </li>
        ))}
      </ul>
      <dl className="space-y-2 border-t border-ivory-line pt-4 text-sm dark:border-strokedark">
        {amounts
          .filter(({ amountVnd }) => amountVnd !== 0)
          .map(({ label, amountVnd }) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="text-muted dark:text-bodydark">{label}</dt>
              <dd>
                <Money amountVnd={amountVnd} size="sm" />
              </dd>
            </div>
          ))}
        <div className="flex justify-between gap-4 font-semibold">
          <dt>Tổng đơn</dt>
          <dd>
            <Money amountVnd={order.totalVnd} />
          </dd>
        </div>
      </dl>
      {order.couponCode || order.freeshipCode ? (
        <p className="text-sm text-muted dark:text-bodydark">
          Mã đã dùng: {[order.couponCode, order.freeshipCode].filter(Boolean).join(', ')}
        </p>
      ) : null}
    </FormPageSection>
  );
};

const SALE_PAYMENTS = { CASH: 'Tiền mặt', BANK_TRANSFER: 'Chuyển khoản', UNPAID: 'Thu khi giao' } as const;
const SALE_DELIVERIES = { HANDOVER: 'Bàn giao ngay tại cửa hàng', DELIVERY: 'Giao hàng thủ công' } as const;

const Recipient = ({ order, isAdmin }: { readonly order: Order; readonly isAdmin: boolean }) => {
  const place = [order.address, order.ward, order.district, order.city].filter(Boolean).join(', ');
  const facts: readonly (readonly [string, ReactNode])[] = [
    [
      'Người nhận',
      isAdmin && order.userId !== null ? (
        <Link to={`/customers/${order.userId}`} className="underline">
          {order.recipientName}
        </Link>
      ) : (
        order.recipientName
      ),
    ],
    [
      'Số điện thoại',
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <a href={`tel:${order.phone}`} className="underline">
          {order.phone}
        </a>
        <CopyButton name="số điện thoại" text={order.phone} />
      </span>,
    ],
    [
      'Địa chỉ',
      place && (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <span>{place}</span>
          <CopyButton name="địa chỉ" text={place} />
        </span>
      ),
    ],
    ['Lời nhắn của khách', order.note],
    ['Kênh bán', CHANNEL_LABELS[order.salesChannel]],
    ['Giao nhận', order.directSale && SALE_DELIVERIES[order.directSale.fulfillment]],
    ['Tiền thực nhận', order.directSale && SALE_PAYMENTS[order.directSale.payment]],
    ['Người lập đơn', order.createdByUserId && `Tài khoản #${order.createdByUserId}`],
  ];
  return (
    <FormPageSection title="Khách hàng">
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        {facts
          .filter(([, value]) => Boolean(value))
          .map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-muted dark:text-bodydark">{label}</dt>
              <dd className="font-medium wrap-anywhere">{value}</dd>
            </div>
          ))}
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
      actions={
        <p className="text-sm md:text-right">
          <Money amountVnd={order.totalVnd} size="lg" className="block" />
          {order.outstandingVnd > 0 ? (
            <span className="text-danger">
              Còn thu <Money amountVnd={order.outstandingVnd} size="sm" tone="danger" />
            </span>
          ) : null}
        </p>
      }
      aside={
        <>
          <ProcessSection {...work} canCancel={isAdmin} />
          {hasMoneyWork ? <MoneySection {...work} canRecord={isAdmin} /> : null}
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
        </>
      }
      asideAriaLabel="Xử lý đơn"
    >
      <Items order={order} />
      {order.fulfillmentMethod === 'COURIER_COD' ? (
        <DeliverySection {...work} delivery={delivery} canManage={isAdmin} />
      ) : null}
      <VisitSection {...work} />
      <Recipient order={order} isAdmin={isAdmin} />
      <MessagesSection messages={messages} canRetry={isAdmin} onChanged={revalidate} />
    </DetailPage>
  );
};
