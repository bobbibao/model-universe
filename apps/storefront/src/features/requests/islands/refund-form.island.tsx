'use client';

import { BANKS } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { SelectField } from '@/components/select-field';
import { useToast } from '@/components/toast';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { useRequestKey } from '@/lib/use-request-key';
import type { IRefundRequest } from '../refund';

const NUMBER_MAX = 64;
const HOLDER_MAX = 150;
const REASON_MAX = 1000;
const BANK_OPTIONS = BANKS.map(({ bin, label }) => ({ value: bin, label }));

export interface IRefundFormIslandProps {
  readonly maxVnd: number;
  /** Only the whole of it can be asked for. */
  readonly isAmountFixed?: boolean;
  /** `requestKey` stays the same when the same request is sent again. */
  readonly onSend: (request: IRefundRequest, requestKey: string) => Promise<void>;
}

/** Asks for money of the customer that is at the shop, to an account the customer names. */
export const RefundFormIsland = ({ maxVnd, isAmountFixed = false, onSend }: IRefundFormIslandProps) => {
  const t = useTranslations('refundRequest');
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const withKey = useRequestKey();
  const [isBusy, setIsBusy] = useState(false);
  const [isDone, setIsDone] = useState(false);
  if (maxVnd < 1) return null;

  const submit = async (event: SyntheticEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string): string => {
      const value = form.get(name);
      return typeof value === 'string' ? value.trim() : '';
    };
    const request: IRefundRequest = {
      amountVnd: Number(text('amountVnd')),
      reason: text('reason'),
      account: {
        bank: text('bankName'),
        // The bank takes only the digits: spaces, dots and dashes people type in an account number are dropped.
        number: text('accountNumber').replaceAll(/[\s.-]/g, ''),
        holder: text('accountHolder'),
      },
    };
    setIsBusy(true);
    try {
      await withKey(request, (requestKey) => onSend(request, requestKey));
      setIsDone(true);
      notify({ tone: 'success', title: t('toast') });
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <details className="rounded-xl border border-slate-200 p-4">
      <summary className="cursor-pointer font-semibold max-[640px]:-my-2.5 max-[640px]:py-2.5">{t('title')}</summary>
      <p className="mu-note mt-2">{t('customerNotice')}</p>
      {isDone ? (
        <p role="status" className="mt-3 text-sm">
          {t('sent')}
        </p>
      ) : (
        <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(event) => void submit(event)}>
          <label className="mu-field">
            {t('amountLabel')}
            <input
              name="amountVnd"
              type="number"
              inputMode="numeric"
              min="1"
              max={maxVnd}
              step="1"
              required
              defaultValue={maxVnd}
              readOnly={isAmountFixed}
            />
          </label>
          <SelectField
            label={t('bankLabel')}
            name="bankName"
            required
            options={BANK_OPTIONS}
            placeholder={t('bankPlaceholder')}
          />
          <label className="mu-field">
            {t('accountLabel')}
            <input
              name="accountNumber"
              required
              maxLength={NUMBER_MAX}
              inputMode="numeric"
              autoComplete="off"
              pattern="[0-9][0-9 .\-]{2,48}[0-9]"
              title={t('accountHint')}
            />
          </label>
          <label className="mu-field">
            {t('holderLabel')}
            <input name="accountHolder" required maxLength={HOLDER_MAX} />
          </label>
          <label className="mu-field sm:col-span-2">
            {t('customerReasonLabel')}
            <textarea name="reason" required maxLength={REASON_MAX} rows={2} />
          </label>
          <button type="submit" className="mu-button sm:col-span-2" disabled={isBusy}>
            {t('submit')}
          </button>
        </form>
      )}
    </details>
  );
};
