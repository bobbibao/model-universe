'use client';
import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useLocale, useTranslations } from 'next-intl';
import Api from '@/core/client/api/Api';
import type { Reservation } from '@/shared/types/reservation';
import { formatVND } from '@/shared/server/utils/utils';
interface Link {
  checkoutUrl: string;
  qrCode?: string;
  amountVnd: number;
  description: string;
  accountNumber: string;
  accountName: string;
  expiresAt: string;
}
export default function HoldPayment({ row, onUpdated }: { row: Reservation; onUpdated: () => void }) {
  const t = useTranslations('reservation.holdPayment'),
    locale = useLocale();
  const [link, setLink] = useState<Link | null>(null),
    [busy, setBusy] = useState(false);
  const remaining = row.totalVnd - row.paidVnd;
  const nextTarget =
    [20, 40, 50, 60, 70, 100].map((p) => Math.ceil((row.totalVnd * p) / 100)).find((amount) => amount > row.paidVnd) ||
    row.totalVnd;
  if (
    remaining < 1 ||
    row.disputed ||
    row.reconciliationRequired ||
    !['awaiting_payment', 'holding', 'delivery_requested'].includes(row.status)
  )
    return null;
  return (
    <section className="space-y-3 rounded-xl border border-slate-200 p-4">
      <h3 className="font-bold">{t(row.onlinePayment === false ? 'manualTitle' : 'title')}</h3>
      <p className="mu-note">
        {row.paidVnd >= row.minimumInitialVnd
          ? t('topUp')
          : t('minimum', { amount: formatVND(row.minimumInitialVnd, locale) })}
      </p>
      {row.onlinePayment === false ? (
        <div className="space-y-1 text-sm">
          <p>
            {t('manualAmount', {
              amount: formatVND(Math.min(remaining, Math.max(1, nextTarget - row.paidVnd)), locale),
            })}
          </p>
          {row.transfer && (
            <p>
              {t('manualMemo')}: <b>{row.transfer.memo}</b>
            </p>
          )}
          {row.transfer?.account ? (
            <p>
              {row.transfer.account.bankName} · {row.transfer.account.accountNumber} ·{' '}
              {row.transfer.account.accountHolder}
            </p>
          ) : (
            <p className="mu-note">{t('manualAccountPending')}</p>
          )}
          <p className="mu-note">{t(row.paidVnd >= row.minimumInitialVnd ? 'manualNoteHolding' : 'manualNote')}</p>
        </div>
      ) : link ? (
        <div className="space-y-3">
          <strong>{formatVND(link.amountVnd, locale)}</strong>
          {link.qrCode && <QRCodeSVG value={link.qrCode} size={176} title={t('qrTitle')} />}
          <p className="text-sm">
            {link.accountName} · {link.accountNumber}
            <br />
            {t('memo', { memo: link.description })}
          </p>
          <p className="mu-note">{t('qrExpires', { date: new Date(link.expiresAt).toLocaleString(locale) })}</p>
          <a href={link.checkoutUrl} target="_blank" rel="noreferrer" className="underline">
            {t('openCheckout')}
          </a>
        </div>
      ) : (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setBusy(true);
            try {
              setLink(
                (
                  await Api.post(`/reservations/${row.id}/payment-link`, {
                    amountVnd: Number(f.get('amountVnd')),
                    locale,
                  })
                ).data,
              );
            } catch {
              /* The shared API displays the verified server error. */
            } finally {
              setBusy(false);
            }
          }}
        >
          {/* Grows from 12rem, so on a phone the button wraps below instead of squeezing the amount to a few digits. */}
          <label className="mu-field min-w-0 flex-[1_1_12rem]">
            {t('amount')}
            <input
              name="amountVnd"
              type="number"
              inputMode="numeric"
              min="1"
              max={remaining}
              step="1"
              defaultValue={Math.min(remaining, Math.max(1, nextTarget - row.paidVnd))}
              required
            />
          </label>
          <button className="mu-button" disabled={busy}>
            {t('createQr')}
          </button>
        </form>
      )}
      {row.onlinePayment !== false && (
        <button
          className="text-sm font-semibold underline max-[640px]:min-h-11"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await Api.post(`/reservations/${row.id}/sync-payment`, {});
              onUpdated();
            } catch {
              /* The shared API displays the verified server error. */
            } finally {
              setBusy(false);
            }
          }}
        >
          {t('sync')}
        </button>
      )}
    </section>
  );
}
