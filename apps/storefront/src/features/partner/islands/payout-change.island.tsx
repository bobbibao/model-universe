'use client';

import { Button, Checkbox, FormField, Modal, Textarea } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { useSending } from '@/features/account/use-sending';
import { EvidenceField } from '@/features/requests/components/evidence-field';
import {
  accountNumberOf,
  isAccountComplete,
  NO_ACCOUNT,
  PayoutAccountFields,
} from '@/features/requests/components/payout-account-fields';
import { useEvidence } from '@/features/requests/use-evidence';
import { Notice } from '@/features/session/components/notice';
import { MAX_FILES, type Partner, type PartnerStep } from '../partner';

const REASON_MAX = 1000;

type BankChange = Extract<PartnerStep, { action: 'request_bank_change' }>;

export interface IPayoutChangeIslandProps {
  readonly partner: Partner;
  readonly onSend: (change: BankChange) => Promise<void>;
}

/** Asks for payouts to another account; new sales wait until the shop has checked it. */
export const PayoutChangeIsland = ({ partner, onSend }: IPayoutChangeIslandProps) => {
  const t = useTranslations('partner');
  const { isSending, problem, setProblem, send } = useSending();
  const evidence = useEvidence('partner_bank');
  const [isOpen, setIsOpen] = useState(false);
  const [account, setAccount] = useState(NO_ACCOUNT);
  const [reason, setReason] = useState('');
  const [isAgreed, setIsAgreed] = useState(false);

  const submit = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    if (!isAccountComplete(account) || reason.trim() === '') {
      setProblem(t('incomplete'));
      return;
    }
    await send(async () => {
      await onSend({
        action: 'request_bank_change',
        expectedVersion: partner.version,
        bank: {
          bankName: account.bankName.trim(),
          bankAccount: accountNumberOf(account),
          accountHolder: account.accountHolder.trim(),
        },
        evidenceIds: evidence.ids,
        reason: reason.trim(),
        termsAccepted: true,
      });
      setIsOpen(false);
    });
  };

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        onClick={() => {
          setIsOpen(true);
        }}
      >
        {t('changePayout')}
      </Button>
      <Modal
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        title={t('changePayout')}
        description={t('changePayoutNote')}
        closeLabel={t('close')}
        shouldCloseOnOverlayClick={false}
      >
        <form className="space-y-5" noValidate onSubmit={(event) => void submit(event)}>
          <PayoutAccountFields account={account} onChange={setAccount} />
          <EvidenceField
            evidence={evidence}
            label={t('bankPhotos')}
            hint={t('privateNote')}
            isRequired
            maxFiles={MAX_FILES}
          />
          <FormField label={t('changeReason')} isRequired>
            {({ hasError, ...attrs }) => (
              <Textarea
                {...attrs}
                hasError={hasError}
                rows={2}
                maxLength={REASON_MAX}
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value);
                }}
              />
            )}
          </FormField>
          <Checkbox
            checked={isAgreed}
            onCheckedChange={(checked) => {
              setIsAgreed(checked === true);
            }}
            label={t('changeConsent')}
          />
          {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
          <Button
            type="submit"
            className="w-full"
            isLoading={isSending}
            disabled={!isAgreed || evidence.isUploading || evidence.files.length === 0}
          >
            {t('sendChange')}
          </Button>
        </form>
      </Modal>
    </>
  );
};
