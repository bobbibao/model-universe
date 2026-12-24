'use client';

import { nextHoldPaymentVnd } from '@mu/domain';
import { Button, FormField, MoneyInput } from '@mu/ui';
import { useLocale, useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { useSending } from '@/features/account/use-sending';
import { PaymentQr } from '@/features/payment/components/payment-qr';
import { TransferDetails } from '@/features/payment/components/transfer-details';
import { Notice } from '@/features/session/components/notice';
import { isEnglish } from '@/i18n/config';
import type { PostAnswerOf } from '@/lib/api-answer';
import { usePolling } from '@/lib/use-polling';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import type { Hold } from '../hold';

const ASK_INTERVAL_MS = 5000;

export interface IHoldPaymentIslandProps {
  readonly hold: Hold;
  readonly onChange: (hold: Hold) => void;
}

/** The deposit, or a part of the rest: any amount by QR code, or the next step by a transfer made by hand. */
export const HoldPaymentIsland = ({ hold, onChange }: IHoldPaymentIslandProps) => {
  const t = useTranslations('holds');
  const locale = isEnglish(useLocale()) ? 'en' : 'vi';
  const { money } = useShopFormat();
  const { isSending, problem, setProblem, send } = useSending();
  const [link, setLink] = useState<PostAnswerOf<'/api/v1/reservations/{reservationId}/payment-link'>>();
  const { id, totalVnd, paidVnd, remainingVnd, minimumInitialVnd, isOnlinePayment, transfer } = hold;
  const nextVnd = nextHoldPaymentVnd(totalVnd, paidVnd);
  const [amountVnd, setAmountVnd] = useState<number | null>(nextVnd);
  const params = { path: { reservationId: id } };

  const askForMoney = async (): Promise<void> => {
    const next = await answerOf(
      visitorApi().POST('/api/v1/reservations/{reservationId}/payment/reconcile', { params }),
    );
    // Money that did not fit counts as well: the page then says that the shop looks at it.
    if (next.paidVnd === paidVnd && next.unallocatedVnd === hold.unallocatedVnd) return;
    setLink(undefined);
    onChange(next);
  };
  usePolling(askForMoney, ASK_INTERVAL_MS, link !== undefined);

  const openQr = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    if (amountVnd === null || amountVnd < 1 || amountVnd > remainingVnd) {
      setProblem(t('amountInvalid', { max: money(remainingVnd) }));
      return;
    }
    await send(async () => {
      const body = { amountVnd, locale } as const;
      setLink(await answerOf(visitorApi().POST('/api/v1/reservations/{reservationId}/payment-link', { params, body })));
    });
  };

  return (
    <div className="space-y-5">
      <p className="text-sm leading-6 text-ink">
        {paidVnd >= minimumInitialVnd ? t('topUp') : t('minimumNote', { amount: money(minimumInitialVnd) })}
      </p>
      {isOnlinePayment ? null : (
        <>
          <TransferDetails transfer={{ ...transfer, amountVnd: nextVnd }} />
          <p className="text-sm leading-6 text-muted">{t('byHandNote')}</p>
        </>
      )}
      {link ? <PaymentQr payment={link} waiting={t('waitingPayment')} /> : null}
      {isOnlinePayment && !link ? (
        <form noValidate className="flex flex-wrap items-end gap-3" onSubmit={(event) => void openQr(event)}>
          <FormField label={t('amountNow')} className="min-w-0 flex-[1_1_14rem]" isRequired>
            {({ id: fieldId, hasError, 'aria-describedby': describedBy }) => (
              <MoneyInput
                id={fieldId}
                hasError={hasError}
                aria-describedby={describedBy}
                locale={locale}
                valueVnd={amountVnd}
                onValueVndChange={setAmountVnd}
              />
            )}
          </FormField>
          <Button type="submit" isLoading={isSending}>
            {t('showQr')}
          </Button>
        </form>
      ) : null}
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
      {isOnlinePayment ? (
        <Button
          type="button"
          variant="link"
          className="px-0"
          disabled={isSending}
          onClick={() => {
            void send(askForMoney);
          }}
        >
          {t('checkPayment')}
        </Button>
      ) : null}
    </div>
  );
};
