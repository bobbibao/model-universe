'use client';

import { useTranslations } from 'next-intl';
import { type InputHTMLAttributes, type SyntheticEvent, useState } from 'react';
import { BankNameOptions } from '@/components/bank-name-options';
import { useSession } from '@/features/session/islands/session-provider.island';
import { usePhotoInput } from '@/features/trade-in/use-photo-input';
import { accountNumberOf, MAX_FILES, type Partner, type PartnerApplication, PROFILE_FIELDS } from '../partner';

const TEXT_MAX = 500;
const EXPERIENCE_MAX = 1500;
const INPUTS: Partial<Record<keyof PartnerApplication, InputHTMLAttributes<HTMLInputElement>>> = {
  legalName: { autoComplete: 'name' },
  phone: { autoComplete: 'tel', inputMode: 'tel', maxLength: 20 },
  pickupAddress: { autoComplete: 'street-address' },
  bankName: { list: 'partner-bank-names' },
  bankAccount: { inputMode: 'numeric', maxLength: 50 },
  accountHolder: { autoComplete: 'cc-name' },
};

export interface IPartnerFormIslandProps {
  /** `null` for a first application. */
  readonly partner: Partner | null;
  readonly isBusy: boolean;
  readonly onSend: (application: PartnerApplication, evidenceIds: number[]) => void;
}

/** Who sells, from where, and where their money goes. The shop checks all of it. */
export const PartnerFormIsland = ({ partner, isBusy: isSending, onSend }: IPartnerFormIslandProps) => {
  const t = useTranslations('partner');
  const tCommon = useTranslations('common');
  const { account } = useSession();
  // A first application starts from the name and phone of the account.
  const fullName = `${account?.lastName ?? ''} ${account?.firstName ?? ''}`.trim();
  const known: Partial<PartnerApplication> = partner?.application ?? {
    legalName: fullName,
    accountHolder: fullName,
    phone: account?.phone ?? '',
  };
  const [sent] = useState(() =>
    (partner?.evidence ?? []).map(({ id, originalName: name, mimeType }) => ({ id, name, mimeType })),
  );
  const photos = usePhotoInput('partner_verification', { max: MAX_FILES, sent });
  const isBusy = isSending || photos.isUploading;

  const submit = (event: SyntheticEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: keyof PartnerApplication): string => {
      const value = form.get(name);
      return typeof value === 'string' ? value.trim() : '';
    };
    const application = {
      ...{ legalName: text('legalName'), displayName: text('displayName'), phone: text('phone') },
      ...{ pickupAddress: text('pickupAddress'), experience: text('experience'), bankName: text('bankName') },
      ...{ bankAccount: accountNumberOf(text('bankAccount')), accountHolder: text('accountHolder') },
    };
    onSend(
      application,
      photos.files.map(({ id }) => id),
    );
  };

  return (
    <form onSubmit={submit} className="mu-panel space-y-5 p-6" aria-label={t('applicationForm')}>
      <h2 className="mu-heading text-2xl">{t(partner ? 'revise' : 'apply')}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {PROFILE_FIELDS.map((key) => (
          <label className="mu-field" key={key}>
            {t(`fields.${key}`)}
            {key === 'experience' ? (
              <textarea name={key} maxLength={EXPERIENCE_MAX} required defaultValue={known[key]} />
            ) : (
              <input
                name={key}
                maxLength={TEXT_MAX}
                required
                autoComplete="off"
                {...INPUTS[key]}
                defaultValue={known[key]}
              />
            )}
          </label>
        ))}
      </div>
      <BankNameOptions id="partner-bank-names" />
      <label className="mu-field">
        {t('identityPhotos')}
        <input
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          disabled={isBusy || photos.isFull}
          onChange={photos.onChange}
        />
      </label>
      <p className="mu-note">{t('privateNote')}</p>
      <ul>
        {photos.files.map(({ id, name }) => (
          <li key={id} className="flex justify-between gap-3">
            <span className="break-all">{name}</span>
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
      <label className="flex gap-3">
        <input type="checkbox" name="termsAccepted" required />
        {t('consent')}
      </label>
      {/* Sending waits for a photo; this says so instead of leaving a dead button. */}
      {photos.files.length === 0 && <p className="mu-note">{t('photosNeeded')}</p>}
      <button type="submit" className="mu-button" disabled={isBusy || photos.files.length === 0}>
        {tCommon('submit')}
      </button>
    </form>
  );
};
