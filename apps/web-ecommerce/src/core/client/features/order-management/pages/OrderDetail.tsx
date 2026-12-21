'use client';

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { showToast } from '@/shared/client/utils/toast';
import { useParams } from 'next/navigation';
import Link from '@/i18n/navigation';
import { useCurrentUser } from '@/shared/client/providers/CurrentUserProvider';
import Breadcrumb from '@/components/Breadcrumbs/Breadcrumb';
import ConfirmModal from '@/components/Modal/ConfirmModal';
import CancelOrderModal from '@/components/Modal/CancelOrderModal';
import Api from '@/core/client/api/Api';
import OrderStatusBadge from '@/components/OrderStatusBadge';
import { AdminOrderItems, AdminRecipient } from '../components/AdminOrderSummary';
import OrderApi from '@/core/client/api/Order';
import PrepaymentPanel from '../components/PrepaymentPanel';
import FulfillmentPanel from '../components/FulfillmentPanel';
import OrderNotices from '../components/OrderNotices';
import { formatVND } from '@/shared/server/utils/utils';
import type { Order, OrderStatus } from '@/shared/types/order';

const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = { PROCESSING: 'SHIPPED', SHIPPED: 'DELIVERED' };

export default function OrderDetail() {
  const { user: viewer } = useCurrentUser();
  const { id } = useParams<{ id: string }>(),
    orderId = Number(id);
  const t = useTranslations('orderOperations'),
    direct = useTranslations('directSales'),
    checkout = useTranslations('checkout'),
    common = useTranslations('common'),
    locale = useLocale();
  const [order, setOrder] = useState<Order | null>(),
    [pendingStatus, setPendingStatus] = useState<OrderStatus | null>(null),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    setOrder(undefined);
    void OrderApi.getOrder(orderId).then((value) => setOrder(value || null));
  }, [orderId]);
  const changeStatus = async () => {
    if (!pendingStatus) return;
    const result = await OrderApi.updateStatus(orderId, pendingStatus);
    if (result) setOrder(result);
    setPendingStatus(null);
  };
  const cancellation = useTranslations('cancellation');
  const [cancelling, setCancelling] = useState<'staff' | 'approve' | null>(null);
  const cancel = async (input: { reason: string; note?: string }) => {
    const result = await OrderApi.updateStatus(orderId, 'CANCELLED', input);
    if (result) setOrder(result);
    return !!result;
  };
  const reject = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const note = String(new FormData(event.currentTarget).get('note') || '');
    setBusy(true);
    try {
      const result = (await Api.post(`/admin/orders/${orderId}/cancel-request/reject`, { note })).data;
      if (result) setOrder(result);
    } catch {
      /* The toast explains it. */
    } finally {
      setBusy(false);
    }
  };
  const confirmOrder = async () => {
    setBusy(true);
    const result = await OrderApi.confirmOrders([orderId]);
    let fresh: Order | null = null;
    if (result?.confirmed.length) {
      fresh = (await Api.get(`/admin/orders/${orderId}`)).data;
      if (fresh) setOrder(fresh);
    }
    setBusy(false);
    // A courier order's waybill is created by the server just after the confirmation: show it once it exists, so staff
    // do not see "no waybill yet" and make one by hand.
    for (
      let attempt = 0;
      fresh?.fulfillmentMethod === 'COURIER_COD' && !fresh.shipments?.length && attempt < 5;
      attempt++
    ) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      const next: Order | null = (await Api.get(`/admin/orders/${orderId}`)).data;
      if (!next) break;
      fresh = next;
      if (next.shipments?.length) setOrder(next);
    }
  };
  const collect = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const result = await OrderApi.confirmCollection(orderId, {
        amountVnd: Number(form.get('amountVnd')),
        externalReference: String(form.get('externalReference')),
        reason: String(form.get('reason')),
        moneyVerified: form.has('moneyVerified'),
      });
      if (result) {
        setOrder(result);
        showToast.success(t('collectionSaved'));
      }
    } finally {
      setBusy(false);
    }
  };
  if (order === undefined)
    return (
      <p className="mu-note p-8" role="status">
        {common('loading')}
      </p>
    );
  if (!order)
    return (
      <section className="mu-panel p-8">
        <p>{t('missing')}</p>
        <Link href="/admin/orders" className="underline">
          {t('back')}
        </Link>
      </section>
    );
  // Deposit orders move with their handover or waybill events; older orders keep the manual status steps.
  const next = order.fulfillmentMethod ? undefined : NEXT_STATUS[order.status];
  // A checkout payment plan ships only after its upfront transfer is verified (the server enforces it too).
  const awaitingPrepayment = !!order.paymentPlan && (order.prepaidVnd || 0) < (order.upfrontDueVnd || 0);
  // While the customer's cancel request waits, the order moves on only once staff accept or refuse it.
  const cancelPending = order.cancelRequest?.status === 'PENDING';
  const blocked = (next === 'SHIPPED' && awaitingPrepayment) || cancelPending;
  return (
    <>
      <Breadcrumb pageName={checkout('orderNumber', { id: order.id })} />
      <header className="mu-panel order-head">
        <div className="order-head-main">
          <div className="order-head-title">
            <h1>{checkout('orderNumber', { id: order.id })}</h1>
            <OrderStatusBadge status={order.status} />
          </div>
          <p className="order-head-meta">
            <span>{new Date(order.createdAt).toLocaleString(locale)}</span>
            {order.user && (
              <span>
                {order.userId && viewer?.role === 'ADMIN' ? (
                  <Link href={`/admin/customers/${order.userId}`} className="underline underline-offset-4">
                    {order.user.firstName} {order.user.lastName}
                  </Link>
                ) : (
                  <>
                    {order.user.firstName} {order.user.lastName}
                  </>
                )}{' '}
                · {order.user.email}
              </span>
            )}
            {!order.user && order.directSale && <span>{direct('guestLabel')}</span>}
          </p>
        </div>
        <dl className="order-head-money">
          <div>
            <dt>{checkout('total')}</dt>
            <dd className="is-total">{formatVND(order.total, locale)}</dd>
          </div>
          {(order.prepaidVnd || 0) > 0 && order.status !== 'CANCELLED' && (
            <>
              <div>
                <dt>{checkout('prepaid')}</dt>
                <dd>{formatVND(order.prepaidVnd || 0, locale)}</dd>
              </div>
              <div>
                <dt>{checkout('codBalance')}</dt>
                <dd>
                  {formatVND(
                    order.paymentStatus === 'PAID' ? 0 : Math.max(0, order.total - (order.prepaidVnd || 0)),
                    locale,
                  )}
                </dd>
              </div>
            </>
          )}
        </dl>
      </header>
      <div className="order-layout">
        <div className="order-layout-main">
          <AdminOrderItems order={order} />
          {order.directSale && (
            <section className="mu-panel order-sheet text-sm">
              <p className="font-semibold">
                {direct(order.salesChannel || 'COUNTER')} · {direct(order.directSale.fulfillment)}
              </p>
              <p>
                {/* A sale taken unpaid reads as collected once the COD receipt is confirmed, not "unpaid" forever. */}
                {direct(
                  order.directSale.payment === 'UNPAID' && order.paymentStatus === 'PAID'
                    ? 'UNPAID_COLLECTED'
                    : order.directSale.payment,
                )}{' '}
                · {direct('createdBy', { id: order.createdByUserId || 0 })}
              </p>
              <p className="mu-note">{order.user ? direct('linkedCustomer') : direct('guestLabel')}</p>
            </section>
          )}
          <AdminRecipient order={order} />
          <FulfillmentPanel order={order} onChange={setOrder} />
          <OrderNotices order={order} />
        </div>
        <div className="order-layout-side">
          <section className="mu-panel space-y-4 p-5">
            <h2 className="text-lg font-semibold">Xử lý đơn</h2>
            <p className="mu-note">{t('updated', { date: new Date(order.updatedAt).toLocaleString(locale) })}</p>
            {/* The shop confirms the order before its waybill is made; the customer already sees it being prepared. */}
            {order.status === 'PROCESSING' && !order.confirmedAt && (
              <div className="space-y-2 rounded-md border border-dashed border-warning p-3 text-sm">
                <p className="font-semibold">Chờ xác nhận</p>
                <p className="mu-note">
                  {(order.prepaidVnd || 0) < (order.upfrontDueVnd || 0)
                    ? 'Đơn đang chờ khách chuyển khoản trước; xác nhận được sau khi nhận đủ tiền.'
                    : order.cancelRequest?.status === 'PENDING'
                      ? 'Khách đang yêu cầu huỷ: xử lý yêu cầu huỷ trước.'
                      : 'Kiểm tra hàng và thông tin giao. Xác nhận xong, vận đơn được tạo tự động cho đơn giao tận nơi.'}
                </p>
                <button
                  className="mu-button w-full"
                  disabled={
                    busy ||
                    (order.prepaidVnd || 0) < (order.upfrontDueVnd || 0) ||
                    order.cancelRequest?.status === 'PENDING'
                  }
                  onClick={() => void confirmOrder()}
                >
                  Xác nhận đơn
                </button>
              </div>
            )}
            {next && (
              <button className="mu-button w-full" disabled={blocked} onClick={() => setPendingStatus(next)}>
                {t('advance', { status: checkout(`orderStatus.${next}`) })}
              </button>
            )}
            {next && cancelPending && <p className="mu-note">Khách đang yêu cầu huỷ: xử lý yêu cầu huỷ trước.</p>}
            {order.status === 'PROCESSING' && order.cancelRequest?.status === 'PENDING' && (
              <div className="space-y-3 rounded-md border border-dashed border-danger p-3 text-sm">
                <p className="font-semibold">{cancellation('admin.requestTitle')}</p>
                <p>
                  {cancellation(`reasons.${order.cancelRequest.reason}`)}
                  {order.cancelRequest.note ? ` – ${order.cancelRequest.note}` : ''}
                </p>
                {(order.prepaidVnd || 0) > 0 && <p className="mu-note">{cancellation('admin.refundNote')}</p>}
                <button className="mu-button w-full" onClick={() => setCancelling('approve')}>
                  {cancellation('admin.approve')}
                </button>
                <form className="space-y-2" onSubmit={(event) => void reject(event)}>
                  <label className="mu-field">
                    {cancellation('admin.rejectNote')}
                    <textarea name="note" rows={2} minLength={10} maxLength={500} required />
                  </label>
                  <button className="mu-button-secondary w-full" disabled={busy}>
                    {cancellation('admin.reject')}
                  </button>
                </form>
              </div>
            )}
            {order.status === 'PROCESSING' && order.cancelRequest?.status !== 'PENDING' && (
              <button className="mu-button mu-button-secondary w-full" onClick={() => setCancelling('staff')}>
                {checkout('cancelOrder')}
              </button>
            )}
            {order.status === 'CANCELLED' && order.cancelReason && (
              <p className="mu-note">
                {cancellation('cancelledBecause', {
                  by: cancellation(`byForStaff.${order.cancelledBy || 'staff'}`),
                  reason: cancellation(`reasons.${order.cancelReason}`),
                })}
                {order.cancelNote ? ` – ${order.cancelNote}` : ''}
              </p>
            )}
            {next === 'SHIPPED' && awaitingPrepayment && <p className="mu-note">{t('prepayment.blocksShipping')}</p>}
            {order.paymentStatus !== 'PAID' && order.status !== 'CANCELLED' && (
              <p className="mu-note">{t('deliveryIsNotPayment')}</p>
            )}
          </section>
          <PrepaymentPanel order={order} onChange={setOrder} />
          {order.status === 'DELIVERED' &&
            order.paymentStatus === 'PENDING' &&
            order.requiresCollectionConfirmation && (
              <form className="mu-panel space-y-4 p-5" onSubmit={(event) => void collect(event)}>
                <h2 className="text-xl font-bold">{t('collection')}</h2>
                <p className="mu-note">{t('collectionNote')}</p>
                <label className="mu-field">
                  {t('amount')}
                  <input
                    name="amountVnd"
                    type="number" inputMode="numeric"
                    step="1"
                    min="1"
                    required
                    defaultValue={order.total - (order.prepaidVnd || 0)}
                  />
                </label>
                <label className="mu-field">
                  {t('reference')}
                  <input name="externalReference" minLength={8} maxLength={128} required />
                </label>
                <label className="mu-field">
                  {t('reason')}
                  <textarea name="reason" maxLength={1000} required />
                </label>
                <label className="flex items-start gap-2 text-sm">
                  <input className="mt-1" name="moneyVerified" type="checkbox" required />
                  {t('verified')}
                </label>
                <button className="mu-button" disabled={busy}>
                  {common('confirm')}
                </button>
              </form>
            )}
          {order.collectionReceipt && (
            <section className="mu-panel p-5">
              <h2 className="font-bold">{order.directSale ? direct('receiptTitle') : t('collection')}</h2>
              <p className="mt-3">{formatVND(order.collectionReceipt.amountVnd, locale)}</p>
              <p className="mu-note break-all">{order.collectionReceipt.externalReference}</p>
              <p className="mu-note">{new Date(order.collectionReceipt.createdAt).toLocaleString(locale)}</p>
              <p className="mu-note">{order.collectionReceipt.reason}</p>
            </section>
          )}
        </div>
      </div>
      <ConfirmModal
        open={!!pendingStatus}
        title={t('confirmStatus')}
        message={
          pendingStatus ? t('statusMessage', { id: order.id, status: checkout(`orderStatus.${pendingStatus}`) }) : ''
        }
        confirmLabel={common('confirm')}
        danger={pendingStatus === 'CANCELLED'}
        onConfirm={changeStatus}
        onClose={() => setPendingStatus(null)}
      />
      <CancelOrderModal
        open={!!cancelling}
        audience="staff"
        title={cancellation(cancelling === 'approve' ? 'admin.approveTitle' : 'admin.cancelTitle', { id: order.id })}
        notice={`${cancellation('admin.cancelNotice')} ${cancellation('admin.feeNote')}`}
        initialReason={cancelling === 'approve' ? 'customer_request' : undefined}
        initialNote={cancelling === 'approve' ? order.cancelRequest?.note || undefined : undefined}
        onConfirm={cancel}
        onClose={() => setCancelling(null)}
      />
    </>
  );
}
