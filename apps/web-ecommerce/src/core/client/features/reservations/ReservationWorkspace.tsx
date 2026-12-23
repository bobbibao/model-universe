'use client';
import HoldReview from './HoldReview';
import HoldPayment from './HoldPayment';
import RefundRequest, { RefundHistory } from '../finance/RefundRequest';
import RefundToSource from '../finance/RefundToSource';
import { ServiceGuestPanel, ServiceHeader, ServiceTerms } from '@/components/Services/ServiceExperience';

import { useCallback, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import Link from '@/i18n/navigation';
import Api from '@/core/client/api/Api';
import { showToast } from '@/shared/client/utils/toast';
import ProductImage from '@/components/ProductImage';
import type { Reservation } from '@/shared/types/reservation';
import { useCurrentUser } from '@/shared/client/providers/CurrentUserProvider';

export default function ReservationWorkspace({ admin = false }: { admin?: boolean }) {
  const t = useTranslations('reservation'),
    locale = useLocale();
  const { user } = useCurrentUser();
  // Staff read the holds; payments, cancellations and deliveries are the admin's (src/shared/staff-access.ts).
  const manages = admin && user?.role === 'ADMIN';
  const [rows, setRows] = useState<Reservation[]>([]),
    [selected, setSelected] = useState<Reservation | null>(null);
  const [busy, setBusy] = useState(false),
    [failed, setFailed] = useState(false);
  const [action, setAction] = useState('payment');
  const [notifications, setNotifications] = useState<
    { id: number; entityId: number; details: { days: number; expiresAt: string } }[]
  >([]);
  const root = admin ? '/admin/reservations' : '/reservations';
  const money = (value: number) =>
    new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-GB', {
      style: 'currency',
      currency: 'VND',
      maximumFractionDigits: 0,
    }).format(value);
  const load = useCallback(async () => {
    if (!user) return;
    try {
      const response = await Api.get(root);
      setRows(response.data);
      setFailed(false);
      if (!admin) setNotifications((await Api.get('/reservations/notifications')).data);
    } catch {
      setFailed(true);
    }
  }, [root, user, admin]);
  useEffect(() => {
    void load();
  }, [load]);
  const open = useCallback(
    async (id: number) => {
      try {
        const row = (await Api.get(`${root}/${id}`)).data;
        setSelected(row);
        // A customer's cancellation request is what staff need to answer first.
        setAction(row?.status === 'cancel_requested' ? 'cancel' : 'payment');
        // Below the two-column layout the details sit under the whole list, so bring them into view.
        if (window.matchMedia('(max-width: 1023px)').matches)
          requestAnimationFrame(() =>
            document.getElementById('hold-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
          );
      } catch {
        setFailed(true);
      }
    },
    [root],
  );
  // A just-created hold (`?hold=<id>`, from the product page) opens straight away, with how to pay for it.
  const requested = Number(useSearchParams().get('hold'));
  useEffect(() => {
    if (user && Number.isSafeInteger(requested) && requested > 0) void open(requested);
  }, [user, requested, open]);
  const submit = async (event: React.FormEvent<HTMLFormElement>, endpoint: string) => {
    event.preventDefault();
    if (!selected) return;
    const form = new FormData(event.currentTarget);
    const data: Record<string, unknown> = Object.fromEntries(form);
    for (const key of ['amountVnd', 'days']) if (form.has(key)) data[key] = Number(form.get(key));
    if (form.has('moneyVerified')) data.moneyVerified = form.get('moneyVerified') === 'on';
    if (form.has('acknowledgeForfeiture')) data.acknowledgeForfeiture = form.get('acknowledgeForfeiture') === 'on';
    if (endpoint === 'delivery')
      data.shipping = Object.fromEntries(
        ['recipientName', 'phone', 'address', 'city', 'note'].map((key) => [key, form.get(key) || '']),
      );
    setBusy(true);
    try {
      const updated = (await Api.post(`${root}/${selected.id}/${endpoint}`, data)).data;
      setSelected(updated);
      // A hold with no money in it is cancelled at once; one with a deposit waits for the shop to settle it.
      showToast.success(
        t(
          `done.${endpoint === 'cancel' && !admin && updated?.status === 'cancel_requested' ? 'cancelRequest' : endpoint}`,
        ),
      );
      await load();
    } catch {
      /* The shared API displays the server's verified error. */
    } finally {
      setBusy(false);
    }
  };
  const simpleAction = async (endpoint: string) => {
    if (!selected) return;
    setBusy(true);
    try {
      setSelected((await Api.post(`${root}/${selected.id}/${endpoint}`)).data);
      showToast.success(t(`done.${endpoint}`));
      await load();
    } catch {
      /* The shared API reports the failure. */
    } finally {
      setBusy(false);
    }
  };
  const uploadEvidence = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !selected) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('purpose', 'reservation_payment');
      const uploaded = (await Api.post('/evidence', form, { headers: { 'Content-Type': 'multipart/form-data' } })).data;
      setSelected((await Api.post(`/reservations/${selected.id}/evidence`, { evidenceIds: [uploaded.id] })).data);
      showToast.success(t('done.evidence'));
    } catch {
      /* The shared API reports upload validation. */
    } finally {
      setBusy(false);
      event.target.value = '';
    }
  };
  // Only a hold that has started and still has money owed can be extended; the server refuses the rest.
  const canExtend =
    !!selected &&
    ['holding', 'delivery_requested'].includes(selected.status) &&
    !!selected.startedAt &&
    selected.remainingVnd > 0;
  const actions = canExtend ? ['payment', 'extend', 'cancel'] : ['payment', 'cancel'];
  const currentAction = actions.includes(action) ? action : 'payment';
  return (
    <section className="mu-wrap service-workspace py-10">
      <ServiceHeader service="reserve" admin={admin} title={t(admin ? 'adminTitle' : 'title')} />
      {!admin && (
        <div className="hold-discovery-panel">
          <div>
            <strong>{t('startTitle')}</strong>
            <p>{t('startHint')}</p>
          </div>
          <Link className="mu-button" href="/cua-hang">
            {t('startAction')} →
          </Link>
        </div>
      )}
      <ServiceTerms>
        <p>{t('intro')}</p>
        <p>{t('rules')}</p>
        <p>{t('moneyNotice')}</p>
      </ServiceTerms>
      {!user ? (
        <ServiceGuestPanel
          service="reserve"
          signInHref="/auth/signin?redirect=/reservations"
          signInLabel={t('signIn')}
        />
      ) : (
        <>
          {notifications.map((notification) => (
            <button
              key={notification.id}
              className="mu-panel mb-3 block w-full p-4 text-left"
              onClick={() => void open(notification.entityId)}
            >
              {t('reminder', {
                id: notification.entityId,
                days: notification.details.days,
                date: new Date(notification.details.expiresAt).toLocaleDateString(locale),
              })}
            </button>
          ))}
          {failed && (
            <button className="mu-button" onClick={() => void load()}>
              {t('retry')}
            </button>
          )}
          {!failed && rows.length === 0 && (
            <div className="mu-panel p-8">
              <h2 className="text-xl font-bold">{t(admin ? 'adminEmpty' : 'empty')}</h2>
              {!admin && (
                <Link className="mu-button mt-4" href="/cua-hang">
                  {t('explore')}
                </Link>
              )}
            </div>
          )}
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            <div className="space-y-3">
              {rows.map((row) => (
                <button
                  key={row.id}
                  onClick={() => void open(row.id)}
                  className={`mu-panel flex w-full gap-4 p-4 text-left ${selected?.id === row.id ? 'ring-2 ring-cyan-500' : ''}`}
                >
                  <div className="relative h-20 w-20 shrink-0">
                    {/* The name is the heading next to it; the photo adds nothing to the button's name. */}
                    <ProductImage src={row.imageUrl} alt="" sizes="80px" className="object-contain" />
                  </div>
                  <div>
                    <span className="mu-eyebrow">
                      #{row.id} · {t(`status.${row.status}`)}
                    </span>
                    <h2 className="font-bold">{row.productName}</h2>
                    <p className="mu-note">
                      {row.orderId
                        ? t('listMovedToOrder', { deposit: money(row.paidVnd), order: row.orderId })
                        : `${t('paid')}: ${money(row.paidVnd)} / ${money(row.totalVnd)}`}
                    </p>
                    {admin && row.customer && (
                      <p className="mu-note">
                        {t('customerLabel')} {row.customer.name}
                      </p>
                    )}
                  </div>
                </button>
              ))}
            </div>
            {selected && (
              <div id="hold-detail" className="mu-panel scroll-mt-24 space-y-5 p-6 max-[640px]:p-4">
                <div>
                  <p className="mu-eyebrow">
                    #{selected.id} · {t(`status.${selected.status}`)}
                  </p>
                  <h2 className="text-2xl font-bold">{selected.productName}</h2>
                  {admin && selected.customer && (
                    <p className="mt-1 flex flex-wrap gap-x-2 text-sm text-slate-600 dark:text-slate-300">
                      <span>{t('customerLabel')}</span>
                      {manages ? (
                        <Link className="font-semibold underline" href={`/admin/customers/${selected.customer.id}`}>
                          {selected.customer.name}
                        </Link>
                      ) : (
                        <span className="font-semibold">{selected.customer.name}</span>
                      )}
                      {selected.customer.phone && (
                        <a className="underline" href={`tel:${selected.customer.phone}`}>
                          {selected.customer.phone}
                        </a>
                      )}
                      <a className="break-all underline" href={`mailto:${selected.customer.email}`}>
                        {selected.customer.email}
                      </a>
                    </p>
                  )}
                </div>
                <dl className="grid grid-cols-2 gap-3">
                  <div>
                    <dt className="mu-note">
                      {['cancelled', 'expired'].includes(selected.status) && !(selected.unresolvedDepositVnd || 0)
                        ? t('holdTotal')
                        : ['cancelled', 'expired'].includes(selected.status)
                          ? t(admin ? 'pendingReconcile' : 'customerPendingReconcile')
                          : selected.status === 'cancel_requested'
                            ? t('confirmedMoney')
                            : selected.orderId
                              ? t('paidAtHold')
                              : t('remaining')}
                    </dt>
                    <dd className="text-xl font-bold">
                      {money(
                        ['cancelled', 'expired'].includes(selected.status) && !(selected.unresolvedDepositVnd || 0)
                          ? selected.totalVnd
                          : ['cancelled', 'expired'].includes(selected.status)
                            ? selected.unresolvedDepositVnd || 0
                            : selected.status === 'cancel_requested' || selected.orderId
                              ? selected.paidVnd
                              : selected.remainingVnd,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="mu-note">{t('deadline')}</dt>
                    <dd>
                      {selected.status === 'cancelled'
                        ? t('holdEnded')
                        : ['fully_paid', 'PAID_IN_FULL'].includes(selected.status)
                          ? t('status.PAID_IN_FULL')
                          : ['fulfilling', 'completed'].includes(selected.status)
                            ? t('movedToOrder')
                            : selected.expiresAt
                              ? new Date(selected.expiresAt).toLocaleString(locale, {
                                  dateStyle: 'short',
                                  timeStyle: 'short',
                                })
                              : t('notStarted')}
                    </dd>
                  </div>
                </dl>
                {selected.orderId && (
                  <Link
                    className="mu-button"
                    href={admin ? `/admin/orders/${selected.orderId}` : `/order-history?order=${selected.orderId}`}
                  >
                    {t('order')} #{selected.orderId}
                  </Link>
                )}
                {selected.evidence && selected.evidence.length > 0 && (
                  <div>
                    <h3 className="font-bold">{t('evidence')}</h3>
                    {selected.evidence.map((file) => (
                      <a
                        className="mu-note block underline"
                        key={file.id}
                        href={`/api/evidence/${file.id}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {file.originalName}
                      </a>
                    ))}
                  </div>
                )}
                {admin && selected.transfer && !['cancelled', 'completed', 'fulfilling'].includes(selected.status) && (
                  <p className="mu-note">{t('holdPayment.adminMemo', { memo: selected.transfer.memo })}</p>
                )}
                {!admin && (
                  <HoldPayment
                    key={selected.id}
                    row={selected}
                    onUpdated={() => {
                      void open(selected.id);
                      void load();
                    }}
                  />
                )}
                {!admin && selected.status === 'cancel_requested' && (
                  <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
                    {t('cancelPending', { amount: money(selected.paidVnd) })}
                  </p>
                )}
                {!admin && ['awaiting_payment', 'holding', 'delivery_requested'].includes(selected.status) && (
                  <label className="mu-field">
                    {t('uploadEvidence')}
                    <input
                      disabled={busy}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(event) => void uploadEvidence(event)}
                    />
                    <span className="mu-note">{t('evidenceNotice')}</span>
                  </label>
                )}
                {selected.status === 'delivery_requested' && selected.shipping && (
                  <div className="space-y-1 rounded-xl border border-slate-200 p-4 text-sm">
                    <h3 className="font-bold">
                      {t('requested')}: {t(selected.deliveryMethod === 'pickup' ? 'pickup' : 'ship')}
                    </h3>
                    <p>
                      {selected.shipping.recipientName} · {selected.shipping.phone}
                    </p>
                    <p>{[selected.shipping.address, selected.shipping.city].filter(Boolean).join(', ')}</p>
                    {selected.shipping.note && <p className="mu-note">{selected.shipping.note}</p>}
                    <p className="mu-note">{t('codBalance', { amount: money(selected.remainingVnd) })}</p>
                  </div>
                )}
                {admin && selected.status === 'cancel_requested' && (
                  <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
                    {t('adminCancelRequested', {
                      amount: money(selected.paidVnd),
                      reason:
                        [...(selected.events || [])].reverse().find((event) => event.action === 'cancel_requested')
                          ?.reason || '—',
                    })}
                  </p>
                )}
                {manages ? (
                  <>
                    {!['fulfilling', 'completed', 'cancelled'].includes(selected.status) && (
                      <>
                        <label className="mu-field">
                          {t('action')}
                          <select value={currentAction} onChange={(event) => setAction(event.target.value)}>
                            {actions.map((value) => (
                              <option key={value} value={value}>
                                {t(value)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <form
                          key={`${selected.id}-${currentAction}`}
                          onSubmit={(event) => void submit(event, currentAction)}
                          className="space-y-3"
                        >
                          {currentAction === 'payment' && (
                            <>
                              <label className="mu-field">
                                {t('bankEvidence')}
                                <input name="bankEvidenceReference" minLength={8} maxLength={1000} required />
                              </label>
                              <label className="mu-field">
                                {t('amount')}
                                <input name="amountVnd" type="number" inputMode="numeric" min="1" step="1" required />
                              </label>
                              <label className="mu-field">
                                {t('reference')}
                                <input name="externalReference" minLength={8} maxLength={128} required />
                              </label>
                              <label className="flex gap-2">
                                <input name="moneyVerified" type="checkbox" required />
                                {t('verified')}
                              </label>
                            </>
                          )}
                          {currentAction === 'extend' && (
                            <label className="mu-field">
                              {t('days')}
                              <input name="days" type="number" inputMode="numeric" min="1" max="365" required />
                            </label>
                          )}
                          <label className="mu-field">
                            {t('reason')}
                            <textarea name="reason" required maxLength={1000} />
                          </label>
                          <button className="mu-button" disabled={busy}>
                            {t('record')}
                          </button>
                        </form>
                      </>
                    )}
                    {selected.status === 'delivery_requested' && (
                      <button
                        className="mu-button"
                        disabled={busy}
                        onClick={() => void simpleAction('confirm-delivery')}
                      >
                        {t('confirmDelivery')}
                      </button>
                    )}
                  </>
                ) : admin ? null : (
                  <>
                    {['holding', 'fully_paid', 'PAID_IN_FULL'].includes(selected.status) && (
                      <form onSubmit={(event) => void submit(event, 'delivery')} className="space-y-3">
                        <h3 className="font-bold">{t('delivery')}</h3>
                        <label className="mu-field">
                          {t('method')}
                          <select name="deliveryMethod">
                            <option value="delivery">{t('ship')}</option>
                            <option value="pickup">{t('pickup')}</option>
                          </select>
                        </label>
                        {['recipientName', 'phone', 'address', 'city', 'note'].map((key) => (
                          <label className="mu-field" key={key}>
                            {t(key)}
                            <input
                              name={key}
                              required={key !== 'note'}
                              maxLength={key === 'note' ? 500 : 255}
                              // The account's own name and phone to start from; the customer can change them.
                              defaultValue={
                                key === 'recipientName'
                                  ? [user?.lastName, user?.firstName].filter(Boolean).join(' ')
                                  : key === 'phone'
                                    ? (user?.phone ?? '')
                                    : undefined
                              }
                              autoComplete={
                                key === 'phone'
                                  ? 'tel'
                                  : key === 'recipientName'
                                    ? 'name'
                                    : key === 'address'
                                      ? 'street-address'
                                      : undefined
                              }
                            />
                          </label>
                        ))}
                        <p className="mu-note">{t('deliveryNotice')}</p>
                        <button className="mu-button" disabled={busy}>
                          {t('requestDelivery')}
                        </button>
                      </form>
                    )}
                    {selected.status === 'delivery_requested' && (
                      <button
                        className="mu-button"
                        disabled={busy}
                        onClick={() => void simpleAction('cancel-delivery')}
                      >
                        {t('cancelDelivery')}
                      </button>
                    )}
                    {['awaiting_payment', 'holding', 'PAID_IN_FULL', 'expired'].includes(selected.status) && (
                      <form onSubmit={(event) => void submit(event, 'cancel')} className="space-y-3">
                        <p className="mu-note">{t('cancelNotice')}</p>
                        <label className="mu-field">
                          {t('cancelReason')}
                          <input name="reason" required maxLength={1000} />
                        </label>
                        <button className="mu-button" disabled={busy}>
                          {t('cancel')}
                        </button>
                      </form>
                    )}
                  </>
                )}
                {(selected.disputed || selected.reconciliationRequired) && (
                  <p
                    role="status"
                    className="rounded-lg bg-amber-50 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100 p-3 text-sm"
                  >
                    {t('reviewPending')}
                  </p>
                )}
                {manages && <HoldReview id={selected.id} onUpdated={() => void open(selected.id)} />}
                <RefundHistory operations={selected.operations} />
                {manages && ['cancelled', 'expired'].includes(selected.status) && (
                  <RefundToSource
                    key={`source-${selected.id}`}
                    purpose="hold_refund"
                    entityId={selected.id}
                    onUpdated={() => void open(selected.id)}
                  />
                )}
                <RefundRequest
                  key={`refund-${selected.id}`}
                  endpoint={`/reservations/${selected.id}/refund-request`}
                  maximum={Math.max(
                    0,
                    (selected.unresolvedDepositVnd || 0) -
                      (selected.operations || [])
                        .filter((op) => ['requested', 'approved'].includes(op.status))
                        .reduce((n, op) => n + Number(op.amountVnd), 0),
                  )}
                  onUpdated={() => void open(selected.id)}
                />
                {selected.acceptedTerms && (
                  <details>
                    <summary className="cursor-pointer text-sm font-semibold max-[640px]:py-2.5">{t('acceptedTerms')}</summary>
                    <p className="mu-note mt-2">
                      {selected.acceptedTerms.text} ·{' '}
                      {new Date(selected.acceptedTerms.acceptedAt).toLocaleString(locale, {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}
                    </p>
                  </details>
                )}
                {!admin && (
                  <form
                    className="space-y-3 border-t border-slate-200 pt-3"
                    onSubmit={(e) => void submit(e, 'dispute')}
                  >
                    <label className="mu-field">
                      {t('supportLabel')}
                      <textarea name="reason" required maxLength={1000} rows={2} />
                    </label>
                    <button className="mu-button" disabled={busy}>
                      {t('supportSubmit')}
                    </button>
                  </form>
                )}
                <details>
                  <summary className="cursor-pointer font-bold max-[640px]:py-2.5">{t('history')}</summary>
                  <ul className="mt-3 space-y-3">
                    {selected.payments?.map((payment) => (
                      <li key={`p-${payment.id}`} className="mu-note">
                        {t(
                          `paymentKinds.${payment.kind === 'forfeit' ? 'forfeit' : payment.kind === 'refund' ? 'refund' : 'payment'}`,
                        )}{' '}
                        · {money(payment.amountVnd)} · {payment.externalReference}
                      </li>
                    ))}
                    {selected.events?.map((event) => (
                      <li key={`e-${event.id}`} className="mu-note">
                        {new Date(event.createdAt).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' })} ·{' '}
                        {t.has(`events.${event.action}`) ? t(`events.${event.action}`) : event.action}
                        {/* Staff and system notes stay internal; customers see their own words only. */}
                        {(admin || ['customer_dispute', 'cancel_requested'].includes(event.action)) &&
                          event.reason &&
                          ` · ${event.reason}`}
                      </li>
                    ))}
                  </ul>
                </details>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
