'use client';

import { Button, FormField, Input, MoneyInput, StatusBadge, Textarea } from '@mu/ui';
import { useToast } from '@/components/toast';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { useSending } from '@/features/account/use-sending';
import { EvidenceField } from '@/features/requests/components/evidence-field';
import { useEvidence } from '@/features/requests/use-evidence';
import { Notice } from '@/features/session/components/notice';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { Membership } from '../membership';

const REFERENCE_MIN = 8;
const REFERENCE_MAX = 128;
const NOTE_MAX = 1000;
const LOOK = { submitted: 'pending', approved: 'active', rejected: 'danger' } as const;

export interface IOldPurchaseIslandProps {
  readonly claims: Membership['claims'];
  readonly onSent: () => Promise<void>;
}

/** Points for something bought before the account was there; staff compare it with their books. */
export const OldPurchaseIsland = ({ claims, onSent }: IOldPurchaseIslandProps) => {
  const t = useTranslations('loyalty');
  const { locale, money, date } = useShopFormat();
  const { notify } = useToast();
  const evidence = useEvidence('loyalty_claim');
  const { isSending, problem, setProblem, send } = useSending();
  const [reference, setReference] = useState('');
  const [day, setDay] = useState('');
  const [amountVnd, setAmountVnd] = useState<number | null>(null);
  const [note, setNote] = useState('');

  const submit = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    const transactionReference = reference.trim();
    if (transactionReference.length < REFERENCE_MIN || day === '' || amountVnd === null || amountVnd < 1) {
      setProblem(t('claimIncomplete', { min: REFERENCE_MIN }));
      return;
    }
    await send(async () => {
      const body = {
        ...{ transactionReference, transactionDate: day, claimedVnd: amountVnd, evidenceIds: evidence.ids },
        ...(note.trim() === '' ? {} : { note: note.trim() }),
      };
      await answerOf(visitorApi().POST('/api/v1/loyalty/claims', { body }));
      setReference('');
      setDay('');
      setAmountVnd(null);
      setNote('');
      evidence.clear();
      notify({ tone: 'success', title: t('claimSent') });
      await onSent();
    });
  };

  return (
    <div className="space-y-6">
      {claims.length > 0 ? (
        <ul className="divide-y divide-ivory-line rounded-card border border-ivory-line">
          {claims.map(({ id, status, transactionReference, transactionDate, claimedVnd, reviewReason }) => (
            <li key={id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 py-3 text-sm">
              <div className="min-w-0 leading-6">
                <p className="font-medium wrap-anywhere text-ink">{transactionReference}</p>
                <p className="text-muted">
                  {date(transactionDate)} · {money(claimedVnd)}
                </p>
                {reviewReason ? <p className="wrap-anywhere text-ink">{reviewReason}</p> : null}
              </div>
              <StatusBadge status={LOOK[status]} label={t(`claimStates.${status}`)} />
            </li>
          ))}
        </ul>
      ) : null}
      <form className="space-y-5" noValidate onSubmit={(event) => void submit(event)}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label={t('claimReference')} isRequired>
            {({ hasError, ...attrs }) => (
              <Input
                {...attrs}
                hasError={hasError}
                autoComplete="off"
                maxLength={REFERENCE_MAX}
                value={reference}
                onChange={(event) => {
                  setReference(event.target.value);
                }}
              />
            )}
          </FormField>
          <FormField label={t('claimDay')} isRequired>
            {({ hasError, ...attrs }) => (
              <Input
                {...attrs}
                hasError={hasError}
                type="date"
                value={day}
                onChange={(event) => {
                  setDay(event.target.value);
                }}
              />
            )}
          </FormField>
          <FormField label={t('claimAmount')} isRequired>
            {({ id, hasError, 'aria-describedby': describedBy }) => (
              <MoneyInput
                id={id}
                hasError={hasError}
                aria-describedby={describedBy}
                locale={locale}
                valueVnd={amountVnd}
                onValueVndChange={setAmountVnd}
              />
            )}
          </FormField>
        </div>
        <FormField label={t('claimNote')}>
          {({ hasError, ...attrs }) => (
            <Textarea
              {...attrs}
              hasError={hasError}
              rows={2}
              maxLength={NOTE_MAX}
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
              }}
            />
          )}
        </FormField>
        <EvidenceField evidence={evidence} label={t('claimPhotos')} hint={t('claimPhotosHint')} isRequired />
        {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
        <Button type="submit" isLoading={isSending} disabled={evidence.isUploading || evidence.files.length === 0}>
          {t('sendClaim')}
        </Button>
        {evidence.files.length === 0 ? <p className="text-sm text-muted">{t('claimPhotoNeeded')}</p> : null}
      </form>
    </div>
  );
};
