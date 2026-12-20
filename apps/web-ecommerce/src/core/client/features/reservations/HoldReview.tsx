'use client';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Api from '@/core/client/api/Api';
import { showToast } from '@/shared/client/utils/toast';
export default function HoldReview({ id, onUpdated }: { id: number; onUpdated: () => void }) {
  const t = useTranslations('reservation.review');
  const [action, setAction] = useState('dispute'),
    [busy, setBusy] = useState(false);
  return (
    <details className="rounded-xl border border-slate-200 p-4">
      <summary className="cursor-pointer font-semibold">{t('title')}</summary>
      <form
        className="mt-3 space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          setBusy(true);
          try {
            await Api.post(`/admin/reservations/${id}/review`, {
              ...Object.fromEntries(f),
              action,
              amountVnd: Number(f.get('amountVnd')),
              moneyVerified: f.has('moneyVerified'),
            });
            form.reset();
            showToast.success(t('saved'));
            onUpdated();
          } catch {
            /* The shared API displays the verified server error. */
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="mu-field">
          {t('action')}
          <select value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="dispute">{t('dispute')}</option>
            <option value="resolve_dispute">{t('resolve')}</option>
            <option value="reverse_payment">{t('reverse')}</option>
          </select>
        </label>
        {action === 'resolve_dispute' && (
          <label className="mu-field">
            {t('legalReference')}
            <input name="legalReference" minLength={8} maxLength={1000} required />
          </label>
        )}
        {action === 'reverse_payment' && (
          <>
            <label className="mu-field">
              {t('amount')}
              <input name="amountVnd" type="number" inputMode="numeric" min="1" step="1" required />
            </label>
            <label className="mu-field">
              {t('externalReference')}
              <input name="externalReference" minLength={8} maxLength={128} required />
            </label>
            <label className="flex gap-2 text-sm">
              <input name="moneyVerified" type="checkbox" required />
              {t('verified')}
            </label>
          </>
        )}
        <label className="mu-field">
          {t('reason')}
          <textarea name="reason" required maxLength={1000} rows={2} />
        </label>
        <button className="mu-button" disabled={busy}>
          {t('save')}
        </button>
      </form>
    </details>
  );
}
