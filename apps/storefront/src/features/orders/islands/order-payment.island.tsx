'use client';

import { Button } from '@mu/ui';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { PaymentQr } from '@/features/payment/components/payment-qr';
import { TransferDetails } from '@/features/payment/components/transfer-details';
import { Notice } from '@/features/session/components/notice';
import { isEnglish } from '@/i18n/config';
import { usePolling } from '@/lib/use-polling';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { type Order, orderCode, type OrderPayment } from '../order';

const ASK_INTERVAL_MS = 5000;

export interface IOrderPaymentIslandProps {
  readonly order: Order;
  /** The money arrived: the order says something else now. */
  readonly onPaid: () => Promise<void>;
}

/** What an order still needs before the shop ships it: a QR code while online payment is on, else a transfer by hand. */
export const OrderPaymentIsland = ({ order, onPaid }: IOrderPaymentIslandProps) => {
  const t = useTranslations('orders');
  const locale = isEnglish(useLocale()) ? 'en' : 'vi';
  const { money, time } = useShopFormat();
  const problemText = useAccountProblem();
  const [payment, setPayment] = useState<OrderPayment>();
  const [isOpening, setIsOpening] = useState(false);
  const [problem, setProblem] = useState<string>();
  const { id: orderId, upfrontDueVnd } = order;
  const link = payment?.link ?? null;

  const take = useCallback(
    async (next: OrderPayment): Promise<void> => {
      setPayment(next);
      if (next.paid) await onPaid();
    },
    [onPaid],
  );

  useEffect(() => {
    answerOf(visitorApi().GET('/api/v1/orders/{orderId}/payment', { params: { path: { orderId } } })).then(
      setPayment,
      (error: unknown) => {
        setProblem(problemText(error));
      },
    );
  }, [orderId, problemText]);

  usePolling(
    async () => {
      const params = { path: { orderId } };
      await take(await answerOf(visitorApi().POST('/api/v1/orders/{orderId}/payment/reconcile', { params })));
    },
    ASK_INTERVAL_MS,
    link !== null,
  );

  const openQr = async (): Promise<void> => {
    setIsOpening(true);
    setProblem(undefined);
    try {
      const params = { path: { orderId } };
      const opened = await answerOf(
        visitorApi().POST('/api/v1/orders/{orderId}/payment-link', { params, body: { locale } }),
      );
      setPayment((current) => current && { ...current, link: opened });
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setIsOpening(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm leading-6 text-ink">
        {t(order.paymentPlan === 'full' ? 'dueFull' : 'dueDeposit', { amount: money(upfrontDueVnd) })}
        {order.paymentDueAt === null ? null : ` ${t('dueUntil', { time: time(order.paymentDueAt) })}`}
      </p>
      {link ? <PaymentQr payment={link} waiting={t('waitingPayment')} /> : null}
      {payment?.onlinePayment && !link ? (
        <Button
          type="button"
          isLoading={isOpening}
          onClick={() => {
            void openQr();
          }}
        >
          {t('showQr')}
        </Button>
      ) : null}
      {payment && !payment.onlinePayment ? (
        <TransferDetails
          transfer={{
            amountVnd: payment.upfrontDueVnd - payment.prepaidVnd,
            memo: orderCode(orderId),
            account: payment.receivingAccount,
          }}
        />
      ) : null}
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
    </div>
  );
};
