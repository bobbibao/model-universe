'use client';

import { Button, ConfirmDialog, Modal } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { PaymentQr } from '@/features/payment/components/payment-qr';
import { Notice } from '@/features/session/components/notice';
import { useShopFormat } from '@/lib/use-shop-format';
import type { CheckoutSession } from '../checkout';
import { AmountList } from '../components/amount-list';
import type { OpenCheckout } from '../use-open-checkout';

const ENDED = ['EXPIRED', 'CANCELLED', 'FAILED'] as const satisfies readonly CheckoutSession['status'][];

const SessionAmounts = ({ session }: { readonly session: CheckoutSession }) => {
  const t = useTranslations('payment');
  const { money } = useShopFormat();
  const { totalVnd, upfrontDueVnd, balanceVnd, paymentPlan } = session;

  return (
    <div className="rounded-card border border-ivory-line bg-paper p-4">
      <AmountList
        rows={[
          { key: 'total', label: t('orderTotal'), value: money(totalVnd) },
          {
            key: 'now',
            label: t(paymentPlan === 'full' ? 'payFull' : 'payDeposit'),
            value: <strong className="text-base text-brand">{money(upfrontDueVnd)}</strong>,
          },
          { key: 'later', label: t('payLater'), value: balanceVnd > 0 ? money(balanceVnd) : t('nothingLater') },
        ]}
      />
    </div>
  );
};

const SessionBody = ({ session }: { readonly session: CheckoutSession }) => {
  const t = useTranslations('payment');
  const { status, payment, underpaid: isUnderpaid } = session;
  const ended = ENDED.find((state) => state === status);

  if (ended)
    return (
      <Notice tone="danger">
        <p>{t(`ended.${ended}`)}</p>
      </Notice>
    );
  return (
    <div className="space-y-5">
      {isUnderpaid ? <Notice tone="danger">{t('underpaid')}</Notice> : null}
      <SessionAmounts session={session} />
      {status === 'PAID' || status === 'COMPLETED' ? (
        <Notice tone="success">{t('creatingOrder')}</Notice>
      ) : payment ? (
        <PaymentQr payment={payment} waiting={t('waiting')} />
      ) : (
        <Notice tone="danger">{t('noQr')}</Notice>
      )}
    </div>
  );
};

/** The QR payment of the open checkout, and a note that it waits while the customer does something else. */
export const OpenCheckoutIsland = ({ checkout }: { readonly checkout: OpenCheckout }) => {
  const t = useTranslations('payment');
  const { money } = useShopFormat();
  const problemText = useAccountProblem();
  const [isAsked, setIsAsked] = useState(false);
  const [problem, setProblem] = useState<string>();
  const { session, isWaiting, isShown, show, hide, cancel } = checkout;
  if (!session) return null;

  const cancelPayment = async (): Promise<void> => {
    setProblem(undefined);
    try {
      await cancel();
    } catch (error) {
      setProblem(problemText(error));
    }
  };

  return (
    <>
      {isWaiting ? (
        <section
          aria-labelledby="open-checkout-title"
          className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-gold/50 bg-gold-soft p-4 sm:p-5"
        >
          <div className="min-w-0">
            <h2 id="open-checkout-title" className="font-semibold text-navy-950">
              {t('pendingTitle')}
            </h2>
            <p className="mt-1 text-sm text-ink">
              {t('pendingAmounts', { due: money(session.upfrontDueVnd), total: money(session.totalVnd) })}
            </p>
            <p className="mt-1 text-sm text-ink-muted">{t('pendingNote')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={show}>
              {t('openQr')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setIsAsked(true);
              }}
            >
              {t('cancelPayment')}
            </Button>
          </div>
          {problem === undefined ? null : (
            <Notice tone="danger" className="w-full">
              {problem}
            </Notice>
          )}
        </section>
      ) : null}

      <Modal
        isOpen={isShown}
        onOpenChange={(isOpen) => {
          if (!isOpen) hide();
        }}
        title={t('title')}
        closeLabel={t('close')}
        size="lg"
        shouldCloseOnOverlayClick={false}
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            {isWaiting ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setIsAsked(true);
                }}
              >
                {t('cancelPayment')}
              </Button>
            ) : null}
            <Button type="button" variant="secondary" onClick={hide}>
              {isWaiting ? t('payLaterClose') : t('backToBag')}
            </Button>
          </div>
        }
      >
        <SessionBody session={session} />
        {problem === undefined ? null : (
          <Notice tone="danger" className="mt-4">
            {problem}
          </Notice>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={isAsked}
        onOpenChange={setIsAsked}
        title={t('cancelTitle')}
        description={t('cancelNote')}
        tone="danger"
        confirmLabel={t('cancelPayment')}
        cancelLabel={t('keepPaying')}
        processingLabel={t('processing')}
        onConfirm={cancelPayment}
      />
    </>
  );
};
