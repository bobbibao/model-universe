'use client';

import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { BankNameOptions } from '@/components/bank-name-options';
import { evidencePath } from '@/features/requests/evidence';
import { usePhotoInput } from '@/features/trade-in/use-photo-input';
import { accountNumberOf, MAX_FILES, maskedAccount, type Partner, type PartnerStep } from '../partner';

const TEXT_MAX = 500;
const REASON_MAX = 1000;
const BANK_FIELDS = [
  { name: 'bankName', maxLength: TEXT_MAX, list: 'partner-bank-change-names' },
  { name: 'bankAccount', maxLength: 50, inputMode: 'numeric' },
  { name: 'accountHolder', maxLength: TEXT_MAX },
] as const;

type Action = 'request_bank_change' | 'request_close';
type AccountStep = Extract<PartnerStep, { action: Action }>;

const Pending = ({ partner: { pendingBankChange, bankEvidence } }: { readonly partner: Partner }) => {
  const t = useTranslations('partnerBank');
  if (!pendingBankChange) return null;
  const { bank, reason } = pendingBankChange;
  return (
    <div className="space-y-3 rounded-lg border border-store-muted/30 p-4" role="status">
      <strong>{t('pending')}</strong>
      <p className="mu-note break-words">
        {bank.bankName} · {maskedAccount(bank.bankAccount)} · {bank.accountHolder}
      </p>
      <p className="mu-note break-words">{reason}</p>
      {bankEvidence.map(({ id, originalName }) => (
        <a key={id} className="block break-words underline" target="_blank" rel="noreferrer" href={evidencePath(id)}>
          {originalName}
        </a>
      ))}
    </div>
  );
};

const NewAccount = ({
  photos,
  isBusy,
}: {
  readonly photos: ReturnType<typeof usePhotoInput>;
  readonly isBusy: boolean;
}) => {
  const t = useTranslations('partnerBank');
  const tCommon = useTranslations('common');
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        {BANK_FIELDS.map((input) => (
          <label className="mu-field" key={input.name}>
            {t(input.name)}
            <input {...input} required autoComplete="off" />
          </label>
        ))}
      </div>
      <BankNameOptions id="partner-bank-change-names" />
      <label className="mu-field">
        {t('photos')}
        <input
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          disabled={isBusy || photos.isFull}
          onChange={photos.onChange}
        />
      </label>
      <ul>
        {photos.files.map(({ id, name }) => (
          <li className="flex gap-3" key={id}>
            <span className="min-w-0 break-words">{name}</span>
            <button
              type="button"
              className="underline"
              disabled={isBusy}
              onClick={() => {
                photos.remove(id);
              }}
            >
              {tCommon('remove')}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
};

export interface IPartnerBankIslandProps {
  readonly partner: Partner;
  readonly isBusy: boolean;
  readonly onStep: (step: AccountStep) => void;
}

const AccountForm = ({ partner, isBusy: isSending, onStep }: IPartnerBankIslandProps) => {
  const t = useTranslations('partnerBank');
  const tCommon = useTranslations('common');
  const [action, setAction] = useState<Action>('request_bank_change');
  const photos = usePhotoInput('partner_bank', { max: MAX_FILES });
  const isBankChange = action === 'request_bank_change';
  const isBusy = isSending || photos.isUploading;

  const submit = (event: SyntheticEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string): string => {
      const value = form.get(name);
      return typeof value === 'string' ? value.trim() : '';
    };
    const request = { expectedVersion: partner.version, reason: text('reason'), termsAccepted: true } as const;
    if (!isBankChange) {
      onStep({ ...request, action });
      return;
    }
    const bank = {
      ...{ bankName: text('bankName'), bankAccount: accountNumberOf(text('bankAccount')) },
      accountHolder: text('accountHolder'),
    };
    onStep({ ...request, action, bank, evidenceIds: photos.files.map(({ id }) => id) });
  };

  return (
    <form className="space-y-4" aria-label={t('form')} onSubmit={submit}>
      <label className="mu-field">
        {t('action')}
        <select
          value={action}
          onChange={({ target }) => {
            setAction(target.value === 'request_close' ? 'request_close' : 'request_bank_change');
          }}
        >
          <option value="request_bank_change">{t('change')}</option>
          <option value="request_close">{t('close')}</option>
        </select>
      </label>
      {isBankChange && <NewAccount photos={photos} isBusy={isBusy} />}
      <label className="mu-field">
        {t(isBankChange ? 'reason' : 'reasonClose')}
        <textarea name="reason" required maxLength={REASON_MAX} />
      </label>
      <label className="flex items-start gap-3">
        <input name="consent" type="checkbox" required />
        {t('consent')}
      </label>
      {isBankChange && photos.files.length === 0 && <p className="mu-note">{t('photosNeeded')}</p>}
      <button type="submit" className="mu-button" disabled={isBusy || (isBankChange && photos.files.length === 0)}>
        {tCommon('submit')}
      </button>
    </form>
  );
};

/** Sellers the shop has verified once can move their payouts to another account, or stop. */
export const PartnerBankIsland = (props: IPartnerBankIslandProps) => {
  const t = useTranslations('partnerBank');
  const { partner } = props;
  return (
    <article className="mu-panel space-y-4 p-6">
      <h2 className="mu-heading text-2xl">{t('title')}</h2>
      <p className="mu-note">{t('intro')}</p>
      {partner.pendingBankChange ? <Pending partner={partner} /> : <AccountForm key={partner.version} {...props} />}
    </article>
  );
};
