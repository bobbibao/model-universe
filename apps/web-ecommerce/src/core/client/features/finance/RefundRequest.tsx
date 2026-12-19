'use client';

import SelectField from '@/components/FormElements/SelectField';
import { receivingBanks } from '@/shared/banks';
import { useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Api from '@/core/client/api/Api';
import { showToast } from '@/shared/client/utils/toast';
import { formatVND } from '@/shared/server/utils/utils';
import type { MoneyOperation } from '@/shared/types/money-operation';
// What a refund list shows; a customer's order view carries only these fields.
type RefundRow = Pick<MoneyOperation, 'id' | 'amountVnd' | 'status' | 'createdAt' | 'providerReference'> & {
  details?: {
    source?: { bankName: string | null; maskedAccount: string };
    autoApproval?: unknown;
    payoutFailed?: boolean;
  };
};
export function RefundHistory({ operations = [] }: { operations?: RefundRow[] }) {
  const t = useTranslations('refundRequest'),
    locale = useLocale();
  return (
    <ul className="space-y-3">
      {operations.map((row) => (
        <li key={row.id} className="rounded-lg border border-slate-200 p-3 text-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <strong>{t('amount', { amount: formatVND(Number(row.amountVnd), locale) })}</strong>
            <span>
              {row.details?.payoutFailed
                ? t('payoutFailed')
                : t.has(`status.${row.status}`)
                  ? t(`status.${row.status}`)
                  : row.status}
            </span>
          </div>
          <p className="mu-note">
            {t('requestSent', {
              id: row.id,
              time: new Date(row.createdAt).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }),
            })}
          </p>
          {row.details?.source && (
            <p>
              {t('toSource', {
                bank: row.details.source.bankName || t('bank'),
                account: row.details.source.maskedAccount,
              })}
              {row.details.autoApproval ? ` · ${t('autoApproved')}` : ''}
            </p>
          )}
          {row.providerReference && <p className="break-all">{row.providerReference}</p>}
        </li>
      ))}
    </ul>
  );
}
export default function RefundRequest({
  endpoint,
  maximum,
  onUpdated,
  extraData = {},
  fixedAmount = false,
}: {
  endpoint: string;
  maximum: number;
  onUpdated: () => void;
  extraData?: Record<string, unknown>;
  // The whole open amount must be refunded at once (an order's refund), so the amount is shown but not edited.
  fixedAmount?: boolean;
}) {
  const t = useTranslations('refundRequest');
  // The same form serves staff (an /admin endpoint) and customers, who get plainer wording.
  const staff = endpoint.startsWith('/admin');
  const key = useRef<string | null>(null),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false);
  if (maximum < 1) return null;
  return (
    <details className="rounded-xl border border-slate-200 p-4">
      <summary className="cursor-pointer font-semibold max-[640px]:-my-2.5 max-[640px]:py-2.5">{t('title')}</summary>
      <p className="mu-note mt-2">{t(staff ? 'notice' : 'customerNotice')}</p>
      {done ? (
        <p role="status" className="mt-3 text-sm">
          {t('sent')}
        </p>
      ) : (
        <form
          className="mt-4 grid gap-3 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.currentTarget));
            key.current ||= crypto.randomUUID();
            setBusy(true);
            try {
              await Api.post(endpoint, {
                ...data,
                ...extraData,
                // payOS pays only digits: spaces, dots and dashes people type in an account number are dropped.
                accountNumber: String(data.accountNumber).replace(/[\s.-]/g, ''),
                amountVnd: Number(data.amountVnd),
                requestKey: key.current,
              });
              setDone(true);
              showToast.success(t('toast'));
              onUpdated();
            } catch {
              /* The shared API displays the verified server error. */
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="mu-field">
            {t('amountLabel')}
            <input
              name="amountVnd"
              type="number"
              inputMode="numeric"
              min="1"
              max={maximum}
              step="1"
              required
              defaultValue={maximum}
              readOnly={fixedAmount}
            />
          </label>
          <SelectField
            label={t('bankLabel')}
            name="bankName"
            required
            options={receivingBanks}
            placeholder={t('bankPlaceholder')}
          />
          <label className="mu-field">
            {t('accountLabel')}
            <input
              name="accountNumber"
              required
              maxLength={64}
              inputMode="numeric"
              autoComplete="off"
              pattern="[0-9][0-9 .\-]{2,48}[0-9]"
              title={t('accountHint')}
            />
          </label>
          <label className="mu-field">
            {t('holderLabel')}
            <input name="accountHolder" required maxLength={150} />
          </label>
          <label className="mu-field sm:col-span-2">
            {t(staff ? 'reasonLabel' : 'customerReasonLabel')}
            <textarea name="reason" required maxLength={1000} rows={2} />
          </label>
          <button className="mu-button sm:col-span-2" disabled={busy}>
            {t('submit')}
          </button>
        </form>
      )}
    </details>
  );
}
