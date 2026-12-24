'use client';

import { Button, Checkbox, FormField, Input, Textarea } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { type InputHTMLAttributes, type SyntheticEvent, useState } from 'react';
import { useAccount } from '@/features/account/islands/account-gate.island';
import { useSending } from '@/features/account/use-sending';
import { SectionCard } from '@/features/checkout/components/section-card';
import { EvidenceField } from '@/features/requests/components/evidence-field';
import {
  accountNumberOf,
  isAccountComplete,
  PayoutAccountFields,
} from '@/features/requests/components/payout-account-fields';
import { useEvidenceIn } from '@/features/requests/use-evidence';
import { Notice } from '@/features/session/components/notice';
import { MAX_FILES, type Partner, type PartnerApplication } from '../partner';

const TEXT_MAX = 500;
const EXPERIENCE_MAX = 1500;
const PHONE = /^\+?[\d ()-]{8,20}$/;

type TextKey = 'legalName' | 'displayName' | 'phone' | 'pickupAddress';
const TEXT_FIELDS: readonly (InputHTMLAttributes<HTMLInputElement> & { readonly name: TextKey })[] = [
  { name: 'legalName', autoComplete: 'name' },
  { name: 'displayName', autoComplete: 'off' },
  { name: 'phone', autoComplete: 'tel', type: 'tel' },
  { name: 'pickupAddress', autoComplete: 'street-address' },
];

export interface IPartnerFormIslandProps {
  /** `null` for a first application. */
  readonly partner: Partner | null;
  readonly onSend: (application: PartnerApplication, evidenceIds: number[]) => Promise<void>;
}

/** Who sells, from where, and where their money goes. The shop checks all of it. */
export const PartnerFormIsland = ({ partner, onSend }: IPartnerFormIslandProps) => {
  const t = useTranslations('partner');
  const account = useAccount();
  const { isSending, problem, setProblem, send } = useSending();
  const fullName = [account.lastName, account.firstName].filter(Boolean).join(' ');
  const before = partner?.application;
  const [texts, setTexts] = useState({
    legalName: before?.legalName ?? fullName,
    displayName: before?.displayName ?? '',
    phone: before?.phone ?? account.phone ?? '',
    pickupAddress: before?.pickupAddress ?? '',
    experience: before?.experience ?? '',
  });
  const [payout, setPayout] = useState({
    bankName: before?.bankName ?? '',
    accountNumber: before?.bankAccount ?? '',
    accountHolder: before?.accountHolder ?? fullName,
  });
  const [files, setFiles] = useState(() =>
    (partner?.evidence ?? []).map(({ id, originalName: name, mimeType }) => ({ id, name, mimeType })),
  );
  const [isAgreed, setIsAgreed] = useState(false);
  const evidence = useEvidenceIn('partner_verification', files, (next) => {
    setFiles((current) => [...next(current)]);
  });

  const submit = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    const values = Object.values(texts).map((text) => text.trim());
    if (values.includes('') || !isAccountComplete(payout)) {
      setProblem(t('incomplete'));
      return;
    }
    if (!PHONE.test(texts.phone.trim())) {
      setProblem(t('phoneInvalid'));
      return;
    }
    const application = {
      legalName: texts.legalName.trim(),
      displayName: texts.displayName.trim(),
      phone: texts.phone.trim(),
      pickupAddress: texts.pickupAddress.trim(),
      experience: texts.experience.trim(),
      bankName: payout.bankName.trim(),
      bankAccount: accountNumberOf(payout),
      accountHolder: payout.accountHolder.trim(),
    };
    await send(() => onSend(application, evidence.ids));
  };

  return (
    <SectionCard title={t(partner ? 'revise' : 'apply')}>
      <form className="space-y-5" noValidate onSubmit={(event) => void submit(event)}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {TEXT_FIELDS.map(({ name, ...input }) => (
            <FormField key={name} label={t(`fields.${name}`)} isRequired>
              {({ hasError, ...attrs }) => (
                <Input
                  {...input}
                  {...attrs}
                  hasError={hasError}
                  maxLength={TEXT_MAX}
                  value={texts[name]}
                  onChange={(event) => {
                    const { value } = event.target;
                    setTexts((current) => ({ ...current, [name]: value }));
                  }}
                />
              )}
            </FormField>
          ))}
        </div>
        <FormField label={t('fields.experience')} hint={t('experienceHint')} isRequired>
          {({ hasError, ...attrs }) => (
            <Textarea
              {...attrs}
              hasError={hasError}
              rows={4}
              maxLength={EXPERIENCE_MAX}
              value={texts.experience}
              onChange={(event) => {
                const { value } = event.target;
                setTexts((current) => ({ ...current, experience: value }));
              }}
            />
          )}
        </FormField>
        <PayoutAccountFields account={payout} onChange={setPayout} />
        <EvidenceField
          evidence={evidence}
          label={t('identityPhotos')}
          hint={t('privateNote')}
          isRequired
          maxFiles={MAX_FILES}
        />
        <Checkbox
          checked={isAgreed}
          onCheckedChange={(checked) => {
            setIsAgreed(checked === true);
          }}
          label={t('consent')}
        />
        {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
        <Button
          type="submit"
          isLoading={isSending}
          disabled={!isAgreed || evidence.isUploading || evidence.files.length === 0}
        >
          {t(partner ? 'sendRevision' : 'sendApplication')}
        </Button>
        {evidence.files.length === 0 ? <p className="text-sm text-muted">{t('photosNeeded')}</p> : null}
      </form>
    </SectionCard>
  );
};
