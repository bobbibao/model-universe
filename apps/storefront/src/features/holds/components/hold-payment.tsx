import { nextHoldPaymentVnd } from '@mu/domain';
import { useLocale, useTranslations } from 'next-intl';
import { QRCodeSVG } from 'qrcode.react';
import { type SyntheticEvent, useRef, useState } from 'react';
import { useToast } from '@/components/feedback/toast';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { useSecondsLeft } from '@/features/payment/hooks/use-seconds-left';
import { isEnglish } from '@/i18n/config';
import type { PostAnswerOf } from '@/lib/api/api-answer';
import { usePolling } from '@/hooks/use-polling';
import { useShopFormat } from '@/hooks/use-shop-format';
import { useShownTime } from '@/hooks/use-shown-time';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import type { Hold } from '../utils/hold';

const ASK_INTERVAL_MS = 5000;
const QR_SIZE = 176;

type PaymentLink = PostAnswerOf<'/api/v1/reservations/{reservationId}/payment-link'>;

const ByHand = ({ hold }: { readonly hold: Hold }) => {
  const t = useTranslations('reservation.holdPayment');
  const { money } = useShopFormat();
  const { totalVnd, paidVnd, minimumInitialVnd, transfer } = hold;
  return (
    <div className="space-y-1 text-sm">
      <p>{t('manualAmount', { amount: money(nextHoldPaymentVnd(totalVnd, paidVnd)) })}</p>
      <p>
        {t('manualMemo')}: <b>{transfer.memo}</b>
      </p>
      {transfer.account ? (
        <p>
          {transfer.account.bankName} · {transfer.account.accountNumber} · {transfer.account.accountHolder}
        </p>
      ) : (
        <p className="mu-note">{t('manualAccountPending')}</p>
      )}
      <p className="mu-note">{t(paidVnd >= minimumInitialVnd ? 'manualNoteHolding' : 'manualNote')}</p>
    </div>
  );
};

const ByQr = ({ link }: { readonly link: PaymentLink }) => {
  const t = useTranslations('reservation.holdPayment');
  const { money } = useShopFormat();
  const { dateTime } = useShownTime();
  return (
    <div className="space-y-3">
      <strong>{money(link.amountVnd)}</strong>
      {link.qrCode ? <QRCodeSVG value={link.qrCode} size={QR_SIZE} title={t('qrTitle')} /> : null}
      <p className="text-sm">
        {link.accountName} · {link.accountNumber}
        <br />
        {t('memo', { memo: link.description })}
      </p>
      <p className="mu-note">{t('qrExpires', { date: dateTime(link.expiresAt) })}</p>
      <a href={link.checkoutUrl} target="_blank" rel="noreferrer" className="underline">
        {t('openCheckout')}
      </a>
    </div>
  );
};

export interface IHoldPaymentProps {
  readonly hold: Hold;
  readonly onChange: (hold: Hold) => void;
}

/** The deposit, or a part of the rest: any amount by QR code, or the next step by a transfer made by hand. */
export const HoldPayment = ({ hold, onChange }: IHoldPaymentProps) => {
  const t = useTranslations('reservation.holdPayment');
  const locale = isEnglish(useLocale()) ? 'en' : 'vi';
  const { money } = useShopFormat();
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [isBusy, setIsBusy] = useState(false);
  const busy = useRef(false);
  const [link, setLink] = useState<PaymentLink>();
  const { id, totalVnd, paidVnd, remainingVnd, minimumInitialVnd, isOnlinePayment } = hold;
  const params = { path: { reservationId: id } };
  const seconds = useSecondsLeft(link?.expiresAt, link?.serverTime);
  const isExpired = link !== undefined && seconds === 0;

  const askForMoney = async (): Promise<boolean> => {
    const next = await answerOf(
      visitorApi().POST('/api/v1/reservations/{reservationId}/payment/reconcile', { params }),
    );
    // Money that did not fit counts as well: the page then says that the shop looks at it.
    if (next.paidVnd === paidVnd && next.unallocatedVnd === hold.unallocatedVnd) return false;
    setLink(undefined);
    onChange(next);
    return true;
  };
  usePolling(
    async () => {
      await askForMoney();
    },
    ASK_INTERVAL_MS,
    link !== undefined,
  );

  const send = async (step: () => Promise<unknown>): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    setIsBusy(true);
    try {
      await step();
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
    } finally {
      busy.current = false;
      setIsBusy(false);
    }
  };
  const replaceExpiredQr = (): void => {
    void send(async () => {
      if (!(await askForMoney())) setLink(undefined);
    });
  };
  // The field takes only an amount that can be paid.
  const openQr = (event: SyntheticEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const amountVnd = Number(new FormData(event.currentTarget).get('amountVnd'));
    void send(async () => {
      const body = { amountVnd, locale } as const;
      setLink(await answerOf(visitorApi().POST('/api/v1/reservations/{reservationId}/payment-link', { params, body })));
    });
  };

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 p-4">
      <h3 className="font-bold">{t(isOnlinePayment ? 'title' : 'manualTitle')}</h3>
      <p className="mu-note">
        {paidVnd >= minimumInitialVnd ? t('topUp') : t('minimum', { amount: money(minimumInitialVnd) })}
      </p>
      {!isOnlinePayment && <ByHand hold={hold} />}
      {isOnlinePayment && link && !isExpired && <ByQr link={link} />}
      {isOnlinePayment && isExpired && (
        <div className="space-y-3">
          <p className="text-sm text-danger" role="alert">
            {t('qrExpired')}
          </p>
          <button type="button" className="mu-button" disabled={isBusy} onClick={replaceExpiredQr}>
            {t('newQr')}
          </button>
        </div>
      )}
      {isOnlinePayment && !link && (
        <form className="flex flex-wrap items-end gap-3" onSubmit={openQr}>
          <label className="mu-field min-w-0 flex-[1_1_12rem]">
            {t('amount')}
            <input
              name="amountVnd"
              type="number"
              inputMode="numeric"
              min="1"
              max={remainingVnd}
              step="1"
              defaultValue={nextHoldPaymentVnd(totalVnd, paidVnd)}
              required
            />
          </label>
          <button type="submit" className="mu-button" disabled={isBusy}>
            {t('createQr')}
          </button>
        </form>
      )}
      {isOnlinePayment && (
        <button
          type="button"
          className="text-sm font-semibold underline max-[640px]:min-h-11"
          disabled={isBusy}
          onClick={() => void send(askForMoney)}
        >
          {t('sync')}
        </button>
      )}
    </section>
  );
};
