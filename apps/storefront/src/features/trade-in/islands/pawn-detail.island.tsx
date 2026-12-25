'use client';

import type { paths } from '@mu/api-client';
import { Button, Checkbox, StatusBadge } from '@mu/ui';
import { useToast } from '@/components/toast';
import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import { useSending } from '@/features/account/use-sending';
import { AmountList } from '@/features/checkout/components/amount-list';
import { SectionCard } from '@/features/checkout/components/section-card';
import { TransferDetails } from '@/features/payment/components/transfer-details';
import { EvidenceLinks } from '@/features/requests/components/evidence-links';
import { RefundList } from '@/features/requests/components/refund-list';
import { ReasonActionIsland } from '@/features/requests/islands/reason-action.island';
import { RefundRequestIsland } from '@/features/requests/islands/refund-request.island';
import { refundableVnd } from '@/features/requests/refund';
import { Notice } from '@/features/session/components/notice';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { PawnTerms } from '../components/pawn-terms';
import { AllRequestsLink, RequestFallback } from '../components/request-fallback';
import { RequestHistory } from '../components/request-history';
import { UnitFacts } from '../components/unit-facts';
import { canCancelPawn, isPawnRunning, needsEvidence, type Pawn } from '../trade-in';
import { useRequest } from '@/features/requests/use-request';
import { type DisposalDecision, PawnDisposalIsland } from './pawn-disposal.island';
import { PawnExtensionIsland } from './pawn-extension.island';
import { SendEvidenceIsland } from './send-evidence.island';

type StepBody = paths['/api/v1/pawn/{contractId}/actions']['post']['requestBody']['content']['application/json'];

interface IPawnPartProps {
  readonly request: Pawn;
  readonly take: (body: StepBody, done: string) => Promise<void>;
}

const AcceptTerms = ({ request: { terms, version }, take }: IPawnPartProps) => {
  const t = useTranslations('tradeIn.pawn');
  const { isSending, problem, send } = useSending();
  const [isAccepted, setIsAccepted] = useState(false);
  const [isDisposalAccepted, setIsDisposalAccepted] = useState(false);
  const isDisposalAsked = terms?.disposalAfterGrace ?? false;

  return (
    <div className="mt-5 space-y-3 border-t border-ivory-line pt-4">
      <Checkbox
        checked={isAccepted}
        onCheckedChange={(checked) => {
          setIsAccepted(checked === true);
        }}
        label={t('termsAccepted')}
      />
      {isDisposalAsked ? (
        <Checkbox
          checked={isDisposalAccepted}
          onCheckedChange={(checked) => {
            setIsDisposalAccepted(checked === true);
          }}
          label={t('disposalAccepted')}
        />
      ) : null}
      <Button
        type="button"
        isLoading={isSending}
        disabled={!isAccepted || (isDisposalAsked && !isDisposalAccepted)}
        onClick={() =>
          void send(() =>
            take(
              {
                action: 'accept',
                expectedVersion: version,
                termsAccepted: true,
                disposalTermsAccepted: isDisposalAsked,
              },
              t('acceptedNow'),
            ),
          )
        }
      >
        {t('accept')}
      </Button>
      {problem === undefined ? null : <Notice tone="danger">{problem}</Notice>}
    </div>
  );
};

/** What it takes to get the unit back today. */
const Balance = ({ request }: { readonly request: Pawn }) => {
  const t = useTranslations('tradeIn.pawn');
  const { money, time } = useShopFormat();
  const { balance, dueAt, isOverdue, redeemTransfer } = request;
  const { principalOutstandingVnd, interestOutstandingVnd, availableCreditVnd = 0 } = balance;

  return (
    <SectionCard title={t('redeem')}>
      <div className="space-y-5">
        {isOverdue ? <Notice tone="danger">{t('overdue')}</Notice> : null}
        <AmountList
          rows={[
            ...(principalOutstandingVnd === undefined
              ? []
              : [{ key: 'principal', label: t('principalLeft'), value: money(principalOutstandingVnd) }]),
            {
              key: 'interest',
              label: t('interestLeft', { days: balance.days }),
              value: money(interestOutstandingVnd ?? balance.interestVnd),
            },
            ...(availableCreditVnd > 0
              ? [{ key: 'credit', label: t('credit'), value: `−${money(availableCreditVnd)}`, tone: 'saving' as const }]
              : []),
            { key: 'left', label: t('owed'), value: money(balance.remainingVnd), tone: 'total' },
          ]}
        />
        <p className="text-sm leading-6 text-muted">
          {t('asOf', { time: time(balance.asOf) })}
          {dueAt ? ` ${t('dueAt', { time: time(dueAt) })}` : null}
          {balance.capped ? ` ${t('capped')}` : null}
        </p>
        {redeemTransfer ? <TransferDetails transfer={redeemTransfer} /> : null}
        {redeemTransfer ? <p className="text-sm leading-6 text-muted">{t('redeemNote')}</p> : null}
      </div>
    </SectionCard>
  );
};

const Extension = ({ request, take }: IPawnPartProps) => {
  const t = useTranslations('tradeIn.pawn');
  const { money, time } = useShopFormat();
  const { extensionRequest, dueAt, terms, status, redeemTransfer, version: expectedVersion } = request;

  if (extensionRequest) {
    const { creditDueVnd = 0, creditReceivedVnd, proposedDueAt } = extensionRequest;
    const missingVnd = creditDueVnd - creditReceivedVnd;
    return (
      <SectionCard title={t('extension')}>
        <div className="space-y-4 text-sm leading-6 text-ink">
          <p>{t('extensionWaiting', { time: time(proposedDueAt) })}</p>
          {creditReceivedVnd > 0 ? <p>{t('extensionCreditReceived', { amount: money(creditReceivedVnd) })}</p> : null}
          {missingVnd > 0 ? <p>{t('extensionPay')}</p> : null}
          {missingVnd > 0 && redeemTransfer ? (
            <TransferDetails transfer={{ ...redeemTransfer, amountVnd: missingVnd }} />
          ) : null}
        </div>
      </SectionCard>
    );
  }
  if (!dueAt || (status !== 'active' && status !== 'DUE_GRACE')) return null;
  return (
    <SectionCard title={t('extension')}>
      {terms?.policy.calculation ? (
        <PawnExtensionIsland
          key={dueAt}
          dueAt={dueAt}
          onAsk={(proposedDueAt, details) =>
            take({ action: 'request_extension', expectedVersion, proposedDueAt, details }, t('extensionAsked'))
          }
        />
      ) : (
        <p className="text-sm leading-6 text-ink">{t('extensionOffline')}</p>
      )}
    </SectionCard>
  );
};

const Payments = ({ payments }: Pick<Pawn, 'payments'>) => {
  const t = useTranslations('tradeIn.pawn');
  const { money, time } = useShopFormat();

  return payments.length === 0 ? null : (
    <SectionCard title={t('payments')}>
      <ul className="divide-y divide-ivory-line text-sm">
        {payments.map(({ id, kind, amountVnd, externalReference, createdAt }) => (
          <li key={id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-3">
            <div className="min-w-0">
              <p className="font-medium text-ink">{t(`paymentKinds.${kind}`)}</p>
              <p className="wrap-anywhere text-muted">
                {time(createdAt)} · {externalReference}
              </p>
            </div>
            <p className="font-semibold text-ink tabular-nums">{money(amountVnd)}</p>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
};

/** Where the money of the sale went, as the shop booked it. */
const DisposalLedger = ({ disposal }: { readonly disposal: NonNullable<Pawn['disposal']> }) => {
  const t = useTranslations('tradeIn.disposal');
  const { money } = useShopFormat();

  return (
    <SectionCard title={t('ledger')}>
      {disposal.reconciliationRequired ? (
        <Notice tone="danger" className="mb-4">
          {t('review')}
        </Notice>
      ) : null}
      <AmountList
        rows={[
          { key: 'proceeds', label: t('proceeds'), value: money(disposal.proceedsVnd) },
          { key: 'costs', label: t('costs'), value: money(disposal.costsVnd) },
          { key: 'left', label: t('left'), value: money(disposal.remainingVnd) },
          { key: 'surplus', label: t('surplus'), value: money(disposal.surplusVnd) },
          { key: 'surplusPaid', label: t('surplusPaid'), value: money(disposal.surplusPaidVnd) },
        ]}
      />
    </SectionCard>
  );
};

/** Money of the customer that is left at the shop after they redeemed the unit. */
const surplusOf = ({ balance, paidAt, refunds }: Pawn): number =>
  paidAt === null ? 0 : refundableVnd(balance.surplusCreditVnd ?? balance.availableCreditVnd ?? 0, refunds);

/** One contract: the loan, what is owed, and every step the customer can take. */
export const PawnDetailIsland = ({ requestId }: { readonly requestId: number }) => {
  const t = useTranslations('tradeIn');
  const { money, time } = useShopFormat();
  const { notify } = useToast();
  const params = { path: { contractId: requestId } };
  const ask = useCallback((): Promise<Pawn> => {
    const path = { contractId: requestId };
    return answerOf(visitorApi().GET('/api/v1/pawn/{contractId}', { params: { path } }));
  }, [requestId]);
  const { request, error, reload, step } = useRequest(ask);

  if (!request) return <RequestFallback service="pawn" error={error} onRetry={() => void reload()} />;

  const { status, terms, webQuote, governance, version: expectedVersion } = request;
  const take = async (body: StepBody, done: string): Promise<void> => {
    await step(() => answerOf(visitorApi().POST('/api/v1/pawn/{contractId}/actions', { params, body })));
    notify({ tone: 'success', title: done });
  };
  const decide = async (body: DisposalDecision, done: string): Promise<void> => {
    await step(() => answerOf(visitorApi().POST('/api/v1/pawn/{contractId}/disposal/decision', { params, body })));
    notify({ tone: 'success', title: done });
  };
  const contractIds = request.contractEvidenceIds;
  const surplusVnd = surplusOf(request);

  return (
    <div className="space-y-6">
      <SectionCard
        title={request.asset.name}
        action={<StatusBadge status={status} label={t(`pawnStatuses.${status}`)} />}
      >
        <p className="text-sm text-muted">{t('sentAt', { code: request.code, time: time(request.createdAt) })}</p>
        <p className="mt-3 leading-7 text-ink">
          {t(status === 'accepted' && contractIds.length > 0 ? 'pawn.contractInReview' : `pawnNext.${status}`)}
        </p>
        {governance.disputed ? (
          <Notice tone="danger" className="mt-4">
            {t('pawn.disputed')}
          </Notice>
        ) : null}
      </SectionCard>

      {needsEvidence(request) ? (
        <SectionCard title={t('moreEvidence')}>
          {request.conditionCaseReviewNote ? (
            <Notice tone="success" className="mb-4">
              {request.conditionCaseReviewNote}
            </Notice>
          ) : null}
          <SendEvidenceIsland
            purpose="pawn"
            label={t('addPhotos')}
            hint={t('morePhotosHint')}
            submitLabel={t('sendPhotos')}
            onSend={async (evidenceIds) => {
              const body = { expectedVersion, evidenceIds };
              await step(() =>
                answerOf(visitorApi().POST('/api/v1/pawn/{contractId}/condition-evidence', { params, body })),
              );
              notify({ tone: 'success', title: t('photosSent') });
            }}
          />
        </SectionCard>
      ) : null}
      {status === 'accepted' && contractIds.length === 0 ? (
        <SectionCard title={t('pawn.signedContract')}>
          <p className="mb-4 text-sm leading-6 text-muted">{t('pawn.signedContractNote')}</p>
          <SendEvidenceIsland
            purpose="pawn"
            label={t('pawn.contractPhotos')}
            hint={t('pawn.contractPhotosHint')}
            submitLabel={t('pawn.sendContract')}
            onSend={(evidenceIds) =>
              take({ action: 'attach_contract', expectedVersion, evidenceIds }, t('pawn.contractSent'))
            }
          />
        </SectionCard>
      ) : null}
      {request.disposalStatement ? (
        <SectionCard title={t('disposal.title')}>
          <PawnDisposalIsland
            key={request.version}
            request={request}
            statement={request.disposalStatement}
            onDecide={decide}
          />
        </SectionCard>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <SectionCard title={t('pawn.terms')}>
          {terms ? (
            <>
              <PawnTerms request={request} />
              {status === 'quoted' ? <AcceptTerms key={expectedVersion} request={request} take={take} /> : null}
            </>
          ) : (
            <div className="space-y-3 text-sm leading-6 text-ink">
              <AmountList
                rows={[
                  {
                    key: 'quote',
                    label: t('expected.pawn'),
                    value:
                      webQuote?.manualReview === null && webQuote.amountVnd !== null
                        ? money(webQuote.amountVnd)
                        : t('shopPrices'),
                  },
                ]}
              />
              <p className="text-muted">{t('pawn.awaitingTerms')}</p>
            </div>
          )}
        </SectionCard>
        <div className="min-w-0 space-y-6">
          {isPawnRunning(request) ? <Balance request={request} /> : null}
          {isPawnRunning(request) && (!governance.disputed || request.extensionRequest) ? (
            <Extension request={request} take={take} />
          ) : null}
          {request.disposal ? <DisposalLedger disposal={request.disposal} /> : null}
          <Payments payments={request.payments} />
          {surplusVnd > 0 || request.refunds.length > 0 ? (
            <SectionCard title={t('pawn.surplus')}>
              <div className="space-y-4">
                <RefundList refunds={request.refunds} />
                {surplusVnd > 0 ? (
                  <RefundRequestIsland
                    maxVnd={surplusVnd}
                    onSend={async (body, requestKey) => {
                      await answerOf(
                        visitorApi().POST('/api/v1/pawn/{contractId}/credit-refund-request', {
                          params: { ...params, header: { 'idempotency-key': requestKey } },
                          body,
                        }),
                      );
                      await reload();
                    }}
                  />
                ) : null}
              </div>
            </SectionCard>
          ) : null}
          <SectionCard title={t('declared')}>
            <div className="space-y-5">
              <UnitFacts request={request} />
              <EvidenceLinks files={request.evidence} />
            </div>
          </SectionCard>
          <SectionCard title={t('history')}>
            <RequestHistory events={request.events} />
          </SectionCard>
          <SectionCard title={t('pawn.help')}>
            <div className="-ml-4 flex flex-col items-start gap-1">
              <ReasonActionIsland
                label={t('pawn.dispute')}
                title={t('pawn.dispute')}
                description={t('pawn.disputeNote')}
                reasonLabel={t('pawn.disputeReason')}
                onSend={(details) => take({ action: 'raise_dispute', expectedVersion, details }, t('pawn.disputeSent'))}
              />
              {canCancelPawn(request) ? (
                <ReasonActionIsland
                  label={t('cancel')}
                  title={t('cancelTitle')}
                  description={t('pawn.cancelNote')}
                  reasonLabel={t('cancelReason')}
                  isDanger
                  onSend={(details) => take({ action: 'cancel', expectedVersion, details }, t('cancelDone'))}
                />
              ) : null}
            </div>
          </SectionCard>
        </div>
      </div>
      <AllRequestsLink service="pawn" />
    </div>
  );
};
