'use client';
import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Api from '@/core/client/api/Api';
import { showToast } from '@/shared/client/utils/toast';
// Customers can ask the shop to hold (deposit) only stock whose ownership staff have checked; until then the product
// page does not offer a hold. `verifiedAt` is when that was last recorded.
export default function ProductOwnership({ productId, verifiedAt }: { productId: number; verifiedAt?: string | null }) {
  const t = useTranslations('adminProducts.ownership'),
    locale = useLocale();
  const [busy, setBusy] = useState(false),
    [saved, setSaved] = useState<string | null>(verifiedAt ?? null);
  return (
    <details className="mt-4 rounded-xl border border-slate-200 p-4">
      <summary className="cursor-pointer font-semibold">
        {t('title')} · {t(saved ? 'open' : 'closed')}
      </summary>
      <p className="mu-note mt-2">{t('note')}</p>
      {saved ? (
        <p role="status" className="mt-3 text-sm">
          {t('verified', { date: new Date(saved).toLocaleString(locale) })}
        </p>
      ) : (
        <form
          className="mt-3 space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setBusy(true);
            try {
              const response = await Api.post(`/admin/products/${productId}/verify-ownership`, {
                ownershipVerified: f.has('ownershipVerified'),
                reference: f.get('reference'),
              });
              setSaved(response.data?.verifiedAt ?? new Date().toISOString());
              showToast.success(t('saved'));
            } catch {
              /* The shared API displays the verified server error. */
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="mu-field">
            {t('reference')}
            <input name="reference" required minLength={8} maxLength={1000} />
          </label>
          <label className="flex gap-2 text-sm">
            <input name="ownershipVerified" type="checkbox" required />
            {t('checked')}
          </label>
          <button type="submit" className="mu-button" disabled={busy}>
            {t('save')}
          </button>
        </form>
      )}
    </details>
  );
}
