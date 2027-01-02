import { Button, DetailPage, formatDateTime, FormPageSection, formatVnd, Icon, Image, Money } from '@mu/ui';
import { Link, type LoaderFunctionArgs, useLoaderData, useOutletContext, useRevalidator } from 'react-router';
import { type Fact, Facts } from '../../../components/display/facts';
import { MoneyLead } from '../../../components/display/money-lead';
import { PersonCard } from '../../../components/display/person-card';
import { Progress } from '../../../components/display/progress';
import { RefundSection } from '../../refunds/components/refund-section';
import { SaleRefundSection } from '../../refunds/components/sale-refund-section';
import { type IAdminSession, mayManageRefunds } from '../../session/utils/session';
import { loadDelivery } from '../../shipping/utils/delivery';
import { DeliverySection } from '../../shipping/components/delivery-section';
import { loadMessages, MessagesSection } from '../components/messages-section';
import { MoneySection } from '../components/money-section';
import { CHANNEL_LABELS, loadOrder, type Order, orderCode } from '../utils/order';
import { OrderStateBadge } from '../components/order-status';
import { orderStepsOf } from '../utils/order-progress';
import { ProcessSection } from '../components/process-section';
import { VisitSection } from '../components/visit-section';
import { recordId } from '../../../lib/api/record-id';

export const loader = async ({ params }: LoaderFunctionArgs) => {
  const orderId = recordId(params.orderId);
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
  const facts: readonly Fact[] = [
    ['Kênh bán', CHANNEL_LABELS[order.salesChannel]],
    ['Giao nhận', order.directSale && SALE_DELIVERIES[order.directSale.fulfillment]],
    ['Tiền thực nhận', order.directSale && SALE_PAYMENTS[order.directSale.payment]],
    ['Người lập đơn', order.createdByUserId && `Tài khoản #${order.createdByUserId}`],
  ];
  return (
    <PersonCard
      name={order.recipientName}
      to={isAdmin && order.userId !== null ? `/customers/${order.userId}` : undefined}
      role="Người nhận"
      phone={order.phone}
      address={place}
      message={order.note}
    >
      <Facts facts={facts} />
    </PersonCard>
  );
};

/** The sum, and how much of it has reached the shop. A cancelled order owes nothing: what was paid is for refunds. */
const Total = ({ order: { status, paymentStatus, totalVnd, outstandingVnd } }: { readonly order: Order }) => {
  const isPaid = paymentStatus === 'PAID' && outstandingVnd === 0;
  const receivedVnd = Math.max(0, totalVnd - outstandingVnd);
  const isShown = status !== 'CANCELLED' && (isPaid || outstandingVnd > 0);
  return (
    <MoneyLead
      name="Số tiền của đơn"
      label="Tổng đơn"
      amountVnd={totalVnd}
      sharePercent={isShown ? (isPaid || totalVnd === 0 ? 100 : (receivedVnd / totalVnd) * 100) : undefined}
      parts={
        isShown && !isPaid
          ? [
              { label: 'Đã nhận', value: formatVnd(receivedVnd) },
              { label: 'Còn thu', value: formatVnd(outstandingVnd) },
            ]
          : []
      }
      note={isShown && isPaid ? 'Đã thanh toán đủ' : undefined}
    />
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
      actions={
        isAdmin && order.status === 'DELIVERED' ? (
          <Button asChild variant="secondary" size="sm">
            <Link to={`/returns/new?order=${order.id}`}>Mở khiếu nại</Link>
          </Button>
        ) : undefined
      }
      status={<OrderStateBadge order={order} />}
      subtitle={`Đặt lúc ${formatDateTime(order.createdAt)} · cập nhật ${formatDateTime(order.updatedAt)}`}
      meta={<Progress label="Tiến độ đơn" steps={orderStepsOf(order)} />}
      // With a form of a refund in it, it may be higher than the window: it then goes along with the page.
      asideClassName={order.status === 'PROCESSING' || order.status === 'SHIPPED' ? undefined : 'lg:static'}
      aside={
        <>
          <Total order={order} />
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
