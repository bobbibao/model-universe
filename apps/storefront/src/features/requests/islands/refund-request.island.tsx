'use client';

import { BANKS } from '@mu/domain';
import { Button, FormField, Input, Modal, MoneyInput, Select, Textarea } from '@mu/ui';
import { useToast } from '@/components/toast';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { useSending } from '@/features/account/use-sending';
import { Notice } from '@/features/session/components/notice';
import { useRequestKey } from '@/lib/use-request-key';
import { useShopFormat } from '@/lib/use-shop-format';
import type { IRefundRequest } from '../refund';

const HOLDER_MAX = 150;
const REASON_MAX = 1000;
const ACCOUNT_NUMBER = /^\d{4,34}$/;

export interface IRefundRequestIslandProps {
  readonly maxVnd: number;
  /** Only the whole of it can be asked for. */
  readonly isAmountFixed?: boolean;
  /** `requestKey` stays the same when the same request is sent again. */
  readonly onSend: (request: IRefundRequest, requestKey: string) => Promise<void>;
}

/** Asks for money of the customer that is at the shop, to an account the customer names. */
export const RefundRequestIsland = ({ maxVnd, isAmountFixed = false, onSend }: IRefundRequestIslandProps) => {
  const t = useTranslations('requests');
  const { locale, money } = useShopFormat();
  const { notify } = useToast();
  const withKey = useRequestKey();
  const { isSending, problem, setProblem, send } = useSending();
  const [isOpen, setIsOpen] = useState(false);
  const [amountVnd, setAmountVnd] = useState<number | null>(maxVnd);
  const [bank, setBank] = useState('');
  const [number, setNumber] = useState('');
  const [holder, setHolder] = useState('');
  const [reason, setReason] = useState('');

  const submit = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    // People write an account number with spaces, dots and dashes; the bank takes only its digits.
    const digits = number.replaceAll(/[\s.-]/g, '');
    if (amountVnd === null || amountVnd < 1 || amountVnd > maxVnd) {
      setProblem(t('refundAmountInvalid', { max: money(maxVnd) }));
      return;
    }
    if (bank === '' || !ACCOUNT_NUMBER.test(digits) || holder.trim() === '' || reason.trim() === '') {
      setProblem(t('refundIncomplete'));
      return;
    }
    const account = { bank, number: digits, holder: holder.trim() };
    const request = { amountVnd, reason: reason.trim(), account };
    await send(async () => {
      await withKey(request, (requestKey) => onSend(request, requestKey));
      notify({ tone: 'success', title: t('refundSent') });
      setIsOpen(false);
    });
  };

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        onClick={() => {
          setAmountVnd(maxVnd);
          setIsOpen(true);
        }}
      >
        {t('askRefund')}
      </Button>
      <Modal
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        title={t('refundTitle')}
        description={t('refundIntro')}
        closeLabel={t('close')}
        shouldCloseOnOverlayClick={false}
      >
        <form className="space-y-5" noValidate onSubmit={(event) => void submit(event)}>
          <FormField
            label={t('refundAmount')}
            hint={isAmountFixed ? undefined : t('atMost', { amount: money(maxVnd) })}
            isRequired
          >
            {({ id, hasError, 'aria-describedby': describedBy }) => (
              <MoneyInput
                id={id}
                hasError={hasError}
                aria-describedby={describedBy}
                locale={locale}
                disabled={isAmountFixed}
                valueVnd={amountVnd}
                onValueVndChange={setAmountVnd}
              />
            )}
          </FormField>
          <FormField label={t('bank')} isRequired>
            {({ id, hasError, 'aria-describedby': describedBy }) => (
              <Select
                id={id}
                hasError={hasError}
                aria-describedby={describedBy}
                placeholder={t('chooseBank')}
                options={BANKS.map(({ bin, name }) => ({ value: bin, label: name }))}
                value={bank}
                onValueChange={setBank}
              />
            )}
          </FormField>
          <FormField label={t('accountNumber')} hint={t('accountNumberHint')} isRequired>
            {({ hasError, ...attrs }) => (
              <Input
                {...attrs}
                hasError={hasError}
                inputMode="numeric"
                autoComplete="off"
                value={number}
                onChange={(event) => {
                  setNumber(event.target.value);
                }}
              />
            )}
          </FormField>
          <FormField label={t('accountHolder')} isRequired>
            {({ hasError, ...attrs }) => (
              <Input
                {...attrs}
                hasError={hasError}
                autoComplete="off"
                autoCapitalize="characters"
                maxLength={HOLDER_MAX}
                value={holder}
                onChange={(event) => {
                  setHolder(event.target.value);
                }}
              />
            )}
          </FormField>
          <FormField label={t('refundReason')} isRequired>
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
          {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
          <Button type="submit" className="w-full" isLoading={isSending}>
            {t('sendRefund')}
          </Button>
        </form>
      </Modal>
    </>
  );
};
