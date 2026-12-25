'use client';

import type { paths } from '@mu/api-client';
import { Button, FormField, Input, StatusBadge } from '@mu/ui';
import { useToast } from '@/components/toast';
import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useCallback, useState } from 'react';
import { useSending } from '@/features/account/use-sending';
import { AmountList } from '@/features/checkout/components/amount-list';
import { SectionCard } from '@/features/checkout/components/section-card';
import { TransferDetails } from '@/features/payment/components/transfer-details';
import { EvidenceLinks } from '@/features/requests/components/evidence-links';
import { ReasonActionIsland } from '@/features/requests/islands/reason-action.island';
import { Notice } from '@/features/session/components/notice';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { RequestFallback, AllRequestsLink } from '../components/request-fallback';
import { RequestHistory } from '../components/request-history';
import { UnitFacts } from '../components/unit-facts';
import { type Buyback, canCancelBuyback, needsEvidence, sideOf, type TradeInService } from '../trade-in';
import { useRequest } from '@/features/requests/use-request';
import { ConfirmActionIsland } from '@/features/requests/islands/confirm-action.island';
import { SendEvidenceIsland } from './send-evidence.island';

const TRACKING_MAX = 255;

type StepBody = paths['/api/v1/buyback/{requestId}/actions']['post']['requestBody']['content']['application/json'];

interface IBuybackPartProps {
  readonly request: Buyback;
  readonly take: (body: StepBody, done: string) => Promise<void>;
}

const SendItem = ({ request: { version }, take }: IBuybackPartProps) => {
  const t = useTranslations('tradeIn');
  const { isSending, problem, send } = useSending();
  const [tracking, setTracking] = useState('');

  const submit = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    const inboundReference = tracking.trim();
    if (inboundReference === '') return;
    await send(() =>
      take({ action: 'send_item', expectedVersion: version, inboundReference, inboundCod: false }, t('itemSent')),
    );
  };

  return (
    <form className="space-y-4" onSubmit={(event) => void submit(event)}>
      <p className="text-sm leading-6 text-muted">{t('sendItemNote')}</p>
      <FormField label={t('tracking')} hint={t('trackingHint')} isRequired>
        {({ hasError, ...attrs }) => (
          <Input
            {...attrs}
            hasError={hasError}
            autoComplete="off"
            maxLength={TRACKING_MAX}
            value={tracking}
            onChange={(event) => {
              setTracking(event.target.value);
            }}
          />
        )}
      </FormField>
      <Button type="submit" isLoading={isSending} disabled={tracking.trim() === ''}>
        {t('sendItem')}
      </Button>
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
    </form>
  );
};

/** What the customer decides once the shop has seen the unit. */
const FinalDecision = ({ request, take }: IBuybackPartProps) => {
  const t = useTranslations('tradeIn');
  const { money } = useShopFormat();
  const { finalOffer, tradeQuote, version: expectedVersion } = request;
  const isWaitingForRefund =
    tradeQuote !== null &&
    (tradeQuote.status === 'incomplete' ||
      ((tradeQuote.differenceVnd ?? 0) < 0 && tradeQuote.refundApprovedByUserId === null));

  if (!finalOffer) return null;
  return (
    <div className="space-y-4">
      <p className="text-sm leading-6 text-muted">{t('acceptNote')}</p>
      {isWaitingForRefund ? <Notice tone="success">{t('tradeRefundPending')}</Notice> : null}
      <ConfirmActionIsland
        label={t('acceptPrice')}
        title={t('acceptPriceTitle', { amount: money(finalOffer.amountVnd) })}
        description={t('acceptNote')}
        isDisabled={isWaitingForRefund}
        onSend={() => take({ action: 'accept', expectedVersion }, t('priceAccepted'))}
      />
      <div className="-ml-4 flex flex-col items-start gap-1">
        <ReasonActionIsland
          label={t('askReview')}
          title={t('askReview')}
          description={t('askReviewNote')}
          reasonLabel={t('askReviewReason')}
          onSend={(details) => take({ action: 'request_review', expectedVersion, details }, t('reviewAsked'))}
        />
        <ReasonActionIsland
          label={t('reject')}
          title={t('rejectTitle')}
          description={t('rejectNote')}
          reasonLabel={t('rejectReason')}
          isDanger
          onSend={(details) => take({ action: 'reject', expectedVersion, details }, t('rejected'))}
        />
      </div>
    </div>
  );
};

/** What the shop found out of the box, next to what the customer said. */
const Inspection = ({ request }: { readonly request: Buyback }) => {
  const t = useTranslations('tradeIn');
  const { inspection, inspectedIssues, inspectionEvidence, comparison } = request;

  if (inspection === null && inspectionEvidence.length === 0) return null;
  return (
    <SectionCard title={t('inspection')}>
      <div className="space-y-4 text-sm leading-6 text-ink">
        {inspection === null ? null : <p className="wrap-anywhere whitespace-pre-line">{inspection}</p>}
        {comparison ? (
          <p className="text-muted">
            {t('comparison', { declared: comparison.declaredIssueCount, inspected: comparison.inspectedIssueCount })}
          </p>
        ) : null}
        {inspectedIssues && inspectedIssues.length > 0 ? (
          <ul className="list-disc space-y-1 pl-5">
            {inspectedIssues.map(({ type, quantity, description }) => (
              <li key={`${type}-${description}`} className="wrap-anywhere">
                {t(`issues.${type}`)} × {quantity}
                {description ? `: ${description}` : null}
              </li>
            ))}
          </ul>
        ) : null}
        <EvidenceLinks files={inspectionEvidence} />
      </div>
    </SectionCard>
  );
};

const TradeMoney = ({ request }: { readonly request: Buyback }) => {
  const t = useTranslations('tradeIn');
  const { money } = useShopFormat();
  const { tradeProduct, tradeQuote } = request;

  if (!tradeProduct || !tradeQuote) return null;
  const { differenceVnd, itemPriceVnd, buybackVnd } = tradeQuote;
  return (
    <SectionCard title={t('tradeTitle')}>
      <p className="mb-4 text-sm font-semibold wrap-anywhere text-navy-950">{tradeProduct.name}</p>
      <AmountList
        rows={[
          { key: 'item', label: t('tradeItemPrice'), value: money(itemPriceVnd) },
          { key: 'unit', label: t('tradeUnitPrice'), value: buybackVnd === null ? t('later') : money(buybackVnd) },
          {
            key: 'difference',
            label: differenceVnd === null ? t('difference') : t(`differenceOf.${sideOf(differenceVnd)}`),
            value: differenceVnd === null ? t('later') : money(Math.abs(differenceVnd)),
            tone: 'total',
          },
        ]}
      />
      <p className="mt-3 text-sm leading-6 text-muted">{t(`tradeStatuses.${tradeQuote.status}`)}</p>
      <p className="mt-1 text-sm leading-6 text-muted">{t('tradeNoPoints')}</p>
    </SectionCard>
  );
};

const Offers = ({ request }: { readonly request: Buyback }) => {
  const t = useTranslations('tradeIn');
  const { money, time } = useShopFormat();
  const { estimate, preliminaryOffer, finalOffer, payout } = request;
  const isPriced = estimate?.manualReview === null && estimate.estimateVnd !== null;

  return (
    <SectionCard title={t('prices')}>
      <AmountList
        rows={[
          {
            key: 'estimate',
            label: t('estimated'),
            value: isPriced ? money(estimate.estimateVnd ?? 0) : t('shopPrices'),
          },
          ...(preliminaryOffer
            ? [{ key: 'preliminary', label: t('preliminary'), value: money(preliminaryOffer.amountVnd) }]
            : []),
          ...(finalOffer
            ? [{ key: 'final', label: t('final'), value: money(finalOffer.amountVnd), tone: 'total' as const }]
            : []),
        ]}
      />
      {(finalOffer ?? preliminaryOffer)?.details ? (
        <p className="mt-3 text-sm leading-6 wrap-anywhere text-ink">{(finalOffer ?? preliminaryOffer)?.details}</p>
      ) : null}
      <p className="mt-3 text-sm leading-6 text-muted">{t(finalOffer ? 'finalNote' : 'preliminaryNote')}</p>
      {payout ? (
        <div className="mt-4">
          <Notice tone="success">
            {t(`payouts.${payout.direction}`, { amount: money(payout.amountVnd), time: time(payout.createdAt) })}
          </Notice>
        </div>
      ) : null}
    </SectionCard>
  );
};

export interface IBuybackDetailIslandProps {
  readonly service: TradeInService;
  readonly requestId: number;
}

/** One unit on its way to the shop, and every step the customer can take. */
export const BuybackDetailIsland = ({ service, requestId }: IBuybackDetailIslandProps) => {
  const t = useTranslations('tradeIn');
  const { time } = useShopFormat();
  const { notify } = useToast();
  const ask = useCallback((): Promise<Buyback> => {
    const params = { path: { requestId } };
    return answerOf(visitorApi().GET('/api/v1/buyback/{requestId}', { params }));
  }, [requestId]);
  const { request, error, reload, step } = useRequest(ask);

  if (!request) return <RequestFallback service={service} error={error} onRetry={() => void reload()} />;

  const { status, version: expectedVersion, returnTerms, evidenceRequest, differenceTransfer } = request;
  const take = async (body: StepBody, done: string): Promise<void> => {
    const params = { path: { requestId } };
    await step(() => answerOf(visitorApi().POST('/api/v1/buyback/{requestId}/actions', { params, body })));
    notify({ tone: 'success', title: done });
  };
  const words = [request.conditionCaseStatus === 'needs_evidence' ? request.conditionCaseReviewNote : evidenceRequest];

  return (
    <div className="space-y-6">
      <SectionCard
        title={request.asset.name}
        action={<StatusBadge status={status} label={t(`buybackStatuses.${status}`)} />}
      >
        <p className="text-sm text-muted">{t('sentAt', { code: request.code, time: time(request.createdAt) })}</p>
        <p className="mt-3 leading-7 text-ink">{t(`buybackNext.${status}`)}</p>
        {request.inboundReference ? (
          <p className="mt-2 text-sm wrap-anywhere text-muted">
            {t('trackingSent', { code: request.inboundReference })}
          </p>
        ) : null}
      </SectionCard>

      {needsEvidence(request) ? (
        <SectionCard title={t('moreEvidence')}>
          {words.filter(Boolean).map((text) => (
            <Notice key={text} tone="success" className="mb-4">
              {text}
            </Notice>
          ))}
          <SendEvidenceIsland
            purpose="buyback"
            label={t('addPhotos')}
            hint={t('moreHint')}
            submitLabel={t('sendPhotos')}
            hasNote
            onSend={(evidenceIds, note) =>
              take(
                { action: 'add_evidence', expectedVersion, evidenceIds, ...(note === '' ? {} : { details: note }) },
                t('photosSent'),
              )
            }
          />
        </SectionCard>
      ) : null}
      {status === 'quoted' ? (
        <SectionCard title={t('sendItemTitle')}>
          <SendItem request={request} take={take} />
        </SectionCard>
      ) : null}
      {status === 'awaiting_acceptance' ? (
        <SectionCard title={t('decide')}>
          <FinalDecision request={request} take={take} />
        </SectionCard>
      ) : null}
      {status === 'returning' && returnTerms ? (
        <SectionCard title={t('returnTitle')}>
          <div className="space-y-4 text-sm leading-6 text-ink">
            <p className="wrap-anywhere whitespace-pre-line">{returnTerms.details}</p>
            {returnTerms.tracking ? <p>{t('trackingSent', { code: returnTerms.tracking })}</p> : null}
            {returnTerms.accepted ? (
              <p className="text-muted">{t('returnAccepted')}</p>
            ) : (
              <ConfirmActionIsland
                label={t('acceptReturn')}
                title={t('acceptReturn')}
                description={t('acceptReturnNote')}
                onSend={() => take({ action: 'accept_return', expectedVersion }, t('returnAccepted'))}
              />
            )}
          </div>
        </SectionCard>
      ) : null}
      {differenceTransfer ? (
        <SectionCard title={t('payDifference')}>
          <TransferDetails transfer={differenceTransfer} />
          <p className="mt-3 text-sm leading-6 text-muted">{t('payDifferenceNote')}</p>
        </SectionCard>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <Inspection request={request} />
          <SectionCard title={t('declared')}>
            <div className="space-y-5">
              <UnitFacts request={request} />
              <EvidenceLinks files={request.evidence} />
            </div>
          </SectionCard>
          <SectionCard title={t('history')}>
            <RequestHistory events={request.events} />
          </SectionCard>
        </div>
        <div className="min-w-0 space-y-6">
          <Offers request={request} />
          <TradeMoney request={request} />
          {canCancelBuyback(request) || status === 'reinspection_requested' ? (
            <SectionCard title={t('stop')}>
              <div className="-ml-4">
                {status === 'reinspection_requested' ? (
                  <ReasonActionIsland
                    label={t('reject')}
                    title={t('rejectTitle')}
                    description={t('rejectNote')}
                    reasonLabel={t('rejectReason')}
                    isDanger
                    onSend={(details) => take({ action: 'reject', expectedVersion, details }, t('rejected'))}
                  />
                ) : (
                  <ReasonActionIsland
                    label={t('cancel')}
                    title={t('cancelTitle')}
                    description={t('cancelNote')}
                    reasonLabel={t('cancelReason')}
                    isDanger
                    onSend={(details) => take({ action: 'cancel', expectedVersion, details }, t('cancelDone'))}
                  />
                )}
              </div>
            </SectionCard>
          ) : null}
        </div>
      </div>
      <AllRequestsLink service={service} />
    </div>
  );
};
