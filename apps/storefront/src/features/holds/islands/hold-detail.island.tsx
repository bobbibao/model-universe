'use client';

import { Button, EmptyState, Icon, Image, Skeleton, useToast } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { useShownProblem } from '@/features/account/use-account-problem';
import { useSending } from '@/features/account/use-sending';
import { AmountList } from '@/features/checkout/components/amount-list';
import { SectionCard } from '@/features/checkout/components/section-card';
import { RefundList } from '@/features/requests/components/refund-list';
import { ReasonActionIsland } from '@/features/requests/islands/reason-action.island';
import { RefundRequestIsland } from '@/features/requests/islands/refund-request.island';
import { refundableVnd } from '@/features/requests/refund';
import { Notice } from '@/features/session/components/notice';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import { ApiProblem, answerOf, visitorApi } from '@/lib/visitor-api';
import { HoldTerms } from '../components/hold-terms';
import { HoldHistory } from '../components/hold-history';
import { HoldStateBadge } from '../components/hold-state-badge';
import {
  acceptedTermsOf,
  canAskDelivery,
  canCancel,
  deadlineTextOf,
  type Hold,
  isPayable,
  isUnderReview,
  mainAmountOf,
} from '../hold';
import { HoldDeliveryIsland } from './hold-delivery.island';
import { HoldEvidenceIsland } from './hold-evidence.island';
import { HoldPaymentIsland } from './hold-payment.island';

const HoldRecipient = ({ hold, onChange }: { readonly hold: Hold; readonly onChange: (hold: Hold) => void }) => {
  const t = useTranslations('holds');
  const { money } = useShopFormat();
  const { notify } = useToast();
  const { isSending, problem, send } = useSending();
  const { recipient, deliveryMethod, remainingVnd } = hold;

  const withdraw = (): Promise<void> =>
    send(async () => {
      const params = { path: { reservationId: hold.id } };
      onChange(await answerOf(visitorApi().POST('/api/v1/reservations/{reservationId}/cancel-delivery', { params })));
      notify({ tone: 'success', title: t('deliveryWithdrawn') });
    });

  if (!recipient) return null;
  return (
    <SectionCard title={t(deliveryMethod === 'pickup' ? 'methods.pickup' : 'methods.delivery')}>
      <div className="space-y-1 text-sm leading-6 text-ink">
        <p className="font-semibold">
          {recipient.recipientName} · {recipient.phone}
        </p>
        <p>{[recipient.address, recipient.ward, recipient.district, recipient.city].filter(Boolean).join(', ')}</p>
        {recipient.note ? <p className="text-muted">{recipient.note}</p> : null}
        {remainingVnd > 0 ? <p>{t('codBalance', { amount: money(remainingVnd) })}</p> : null}
      </div>
      {hold.status === 'delivery_requested' && !isUnderReview(hold) ? (
        <Button
          type="button"
          variant="secondary"
          className="mt-4"
          isLoading={isSending}
          onClick={() => void withdraw()}
        >
          {t('withdrawDelivery')}
        </Button>
      ) : null}
      {problem === undefined ? null : (
        <Notice tone="danger" className="mt-3">
          {problem}
        </Notice>
      )}
    </SectionCard>
  );
};

/** One hold: its money, its time and every step the customer can take. */
export const HoldDetailIsland = ({ holdId }: { readonly holdId: number }) => {
  const t = useTranslations('holds');
  const { money, time } = useShopFormat();
  const { notify } = useToast();
  const [hold, setHold] = useState<Hold>();
  const [error, setError] = useState<unknown>();
  const problem = useShownProblem(error);
  const params = { path: { reservationId: holdId } };

  const load = useCallback(async (): Promise<void> => {
    setError(undefined);
    try {
      const path = { reservationId: holdId };
      setHold(await answerOf(visitorApi().GET('/api/v1/reservations/{reservationId}', { params: { path } })));
    } catch (failure) {
      setError(failure);
    }
  }, [holdId]);

  useEffect(() => {
    void load();
  }, [load]);

  const allHolds = (
    <Button asChild variant="secondary">
      <Link href="/reservations">
        <Icon name="chevron-left" size={16} />
        {t('allHolds')}
      </Link>
    </Button>
  );

  if (!hold) {
    if (problem === undefined)
      return (
        <div role="status">
          <span className="sr-only">{t('loading')}</span>
          <Skeleton className="h-80 rounded-panel" />
        </div>
      );
    const isUnknown = error instanceof ApiProblem && error.isNotFound;
    return (
      <EmptyState
        iconName="alert"
        title={isUnknown ? t('noHold') : problem}
        action={
          isUnknown ? (
            allHolds
          ) : (
            <Button type="button" onClick={() => void load()}>
              {t('retry')}
            </Button>
          )
        }
      />
    );
  }

  const main = mainAmountOf(hold);
  const deadline = deadlineTextOf(hold);
  const canPay = isPayable(hold);
  const backVnd = refundableVnd(hold.unresolvedDepositVnd, hold.refunds);
  const terms = acceptedTermsOf(hold);

  const cancel = async (reason: string): Promise<void> => {
    const next = await answerOf(
      visitorApi().POST('/api/v1/reservations/{reservationId}/cancel', { params, body: { reason } }),
    );
    setHold(next);
    notify({ tone: 'success', title: t(next.status === 'cancel_requested' ? 'cancelAsked' : 'cancelled') });
  };
  const dispute = async (reason: string): Promise<void> => {
    setHold(
      await answerOf(visitorApi().POST('/api/v1/reservations/{reservationId}/dispute', { params, body: { reason } })),
    );
    notify({ tone: 'success', title: t('disputeSent') });
  };

  return (
    <div className="space-y-6">
      <SectionCard title={t('holdTitle', { id: hold.id })} action={<HoldStateBadge status={hold.status} />}>
        <div className="flex items-start gap-4">
          <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-control border border-ivory-line bg-paper">
            <Image src={hold.imageUrl} alt="" fit="contain" isFill sizes="80px" className="p-1" />
          </span>
          <div className="min-w-0">
            <p className="font-semibold wrap-anywhere text-navy-950">
              {hold.productName} × {hold.quantity}
            </p>
            <p className="mt-1 text-sm text-muted">{t('askedAt', { time: time(hold.createdAt) })}</p>
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-muted">{t(`amounts.${main.label}`)}</dt>
            <dd className="text-title-sm font-semibold text-navy-950 tabular-nums">{money(main.amountVnd)}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">{t('deadline')}</dt>
            <dd className="font-semibold text-ink">
              {deadline === null && hold.expiresAt !== null
                ? time(hold.expiresAt)
                : t(`deadlines.${deadline ?? 'ended'}`)}
            </dd>
          </div>
        </dl>
        <div className="mt-5 space-y-3 empty:hidden">
          {isUnderReview(hold) ? <Notice tone="success">{t('underReview')}</Notice> : null}
          {hold.status === 'cancel_requested' ? (
            <Notice tone="success">{t('cancelPending', { amount: money(hold.paidVnd) })}</Notice>
          ) : null}
        </div>
        {hold.orderId === null ? null : (
          <Button asChild className="mt-5">
            <Link href={`/order-history?order=${String(hold.orderId)}`}>{t('openOrder', { order: hold.orderId })}</Link>
          </Button>
        )}
      </SectionCard>

      {canPay ? (
        <SectionCard title={t(hold.isOnlinePayment ? 'payTitle' : 'payByHandTitle')}>
          <HoldPaymentIsland key={hold.paidVnd} hold={hold} onChange={setHold} />
        </SectionCard>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <HoldRecipient hold={hold} onChange={setHold} />
          {canAskDelivery(hold) ? (
            <SectionCard title={t('deliveryTitle')}>
              <HoldDeliveryIsland hold={hold} onChange={setHold} />
            </SectionCard>
          ) : null}
          {canPay || hold.evidence.length > 0 ? (
            <SectionCard title={t('evidenceTitle')}>
              <HoldEvidenceIsland hold={hold} canAdd={canPay} onChange={setHold} />
            </SectionCard>
          ) : null}
          <SectionCard title={t('history')}>
            <HoldHistory hold={hold} />
          </SectionCard>
        </div>
        <div className="min-w-0 space-y-6">
          <SectionCard title={t('moneyTitle')}>
            <AmountList
              rows={[
                { key: 'goods', label: t('merchandise'), value: money(hold.originalMerchandiseVnd) },
                ...(hold.discountVnd > 0
                  ? [
                      {
                        key: 'discount',
                        label: t('discount', { code: hold.couponCode ?? '' }),
                        value: `−${money(hold.discountVnd)}`,
                        tone: 'saving' as const,
                      },
                    ]
                  : []),
                { key: 'paid', label: t('amounts.paid'), value: money(hold.paidVnd) },
                { key: 'total', label: t('amounts.holdValue'), value: money(hold.totalVnd), tone: 'total' },
              ]}
            />
            <p className="mt-3 text-sm leading-6 text-muted">{t('shippingApart')}</p>
          </SectionCard>
          {backVnd > 0 || hold.refunds.length > 0 ? (
            <SectionCard title={t('refundTitle')}>
              <div className="space-y-4">
                <RefundList refunds={hold.refunds} />
                {backVnd > 0 ? (
                  <RefundRequestIsland
                    maxVnd={backVnd}
                    onSend={async (body, requestKey) => {
                      await answerOf(
                        visitorApi().POST('/api/v1/reservations/{reservationId}/refunds', {
                          params: { ...params, header: { 'idempotency-key': requestKey } },
                          body,
                        }),
                      );
                      await load();
                    }}
                  />
                ) : null}
              </div>
            </SectionCard>
          ) : null}
          <SectionCard title={t('helpTitle')}>
            <div className="-ml-4 flex flex-col items-start gap-1">
              <ReasonActionIsland
                label={t('askCheck')}
                title={t('askCheck')}
                description={t('askCheckNote')}
                reasonLabel={t('askCheckReason')}
                onSend={dispute}
              />
              {canCancel(hold) ? (
                <ReasonActionIsland
                  label={t('cancel')}
                  title={t('cancelTitle')}
                  description={t('cancelNote')}
                  reasonLabel={t('cancelReason')}
                  isDanger
                  onSend={cancel}
                />
              ) : null}
            </div>
          </SectionCard>
          {terms ? (
            <details className="rounded-panel border border-ivory-line bg-surface p-5 text-sm">
              <summary className="min-h-11 cursor-pointer content-center font-semibold text-ink">
                {t('acceptedTerms')}
              </summary>
              <HoldTerms version={hold.ruleVersion} text={terms.text} />
              <p className="mt-2 text-muted">{time(terms.acceptedAt)}</p>
            </details>
          ) : null}
        </div>
      </div>
      {allHolds}
    </div>
  );
};
