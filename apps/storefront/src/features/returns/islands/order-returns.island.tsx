'use client';

import { Badge, Button, Icon } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { useAccountProblem } from '@/features/account/use-account-problem';
import { SectionCard } from '@/features/checkout/components/section-card';
import type { Order } from '@/features/orders/order';
import { Notice } from '@/features/session/components/notice';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { caseStateOf, type OrderReturns, type ReturnSummary } from '../return';
import { ReturnCaseIsland } from './return-case.island';
import { ReturnRequestIsland } from './return-request.island';

const TONES = {
  REQUESTED: 'warning',
  RECEIVED: 'info',
  REJECTED: 'danger',
  offered: 'warning',
  accepted: 'info',
  rejected: 'info',
  resolved: 'success',
} as const;

interface ICaseProps {
  readonly summary: ReturnSummary;
  readonly onAnswered: () => void;
}

const Case = ({ summary, onAnswered }: ICaseProps) => {
  const t = useTranslations('returns');
  const { date, money } = useShopFormat();
  const state = caseStateOf(summary);
  const [isOpen, setIsOpen] = useState(state.value === 'offered');
  const { id, createdAt, lines, status, adminNote } = summary;

  return (
    <li className="space-y-3 rounded-card border border-ivory-line p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="font-semibold text-ink">
          {t('case', { id })} <span className="font-normal text-muted">· {date(createdAt)}</span>
        </p>
        <Badge tone={TONES[state.value]}>
          {state.kind === 'status' ? t(`status.${state.value}`) : t(`resolution.${state.value}`)}
        </Badge>
      </div>
      <ul className="space-y-1 text-sm leading-6 text-ink">
        {lines.map(({ id: lineId, productName, quantity, reason, refundAmountVnd }) => (
          <li key={lineId} className="wrap-anywhere">
            {productName} × {quantity} · <span className="text-muted">{t(`reasons.${reason}`)}</span>
            {refundAmountVnd !== null && status === 'RECEIVED' ? (
              <span className="font-medium"> · {t('proposedRefund', { amount: money(refundAmountVnd) })}</span>
            ) : null}
          </li>
        ))}
      </ul>
      {status === 'REJECTED' && adminNote ? (
        <Notice tone="danger">{t('refusedBecause', { reason: adminNote })}</Notice>
      ) : null}
      <Button
        type="button"
        variant="ghost"
        aria-expanded={isOpen}
        onClick={() => {
          setIsOpen(!isOpen);
        }}
      >
        {t(isOpen ? 'hideDetail' : 'detail')}
        <Icon name={isOpen ? 'chevron-up' : 'chevron-down'} size={15} />
      </Button>
      {isOpen ? <ReturnCaseIsland returnId={id} onAnswered={onAnswered} /> : null}
    </li>
  );
};

/** The returns of a delivered order, and a new one while its time runs. */
export const OrderReturnsIsland = ({ order }: { readonly order: Order }) => {
  const t = useTranslations('returns');
  const { date } = useShopFormat();
  const problemText = useAccountProblem();
  const [returns, setReturns] = useState<OrderReturns>();
  const [isAsking, setIsAsking] = useState(false);
  const [problem, setProblem] = useState<string>();
  const orderId = order.id;

  const load = useCallback(async (): Promise<void> => {
    setProblem(undefined);
    try {
      setReturns(
        await answerOf(visitorApi().GET('/api/v1/returns/orders/{orderId}', { params: { path: { orderId } } })),
      );
    } catch (error) {
      setProblem(problemText(error));
    }
  }, [orderId, problemText]);

  useEffect(() => {
    void load();
  }, [load]);

  const canAsk = returns?.refusal === null && returns.lines.some(({ returnable }) => returnable > 0);

  return (
    <SectionCard title={t('title')}>
      <div className="space-y-4">
        {problem === undefined ? null : (
          <>
            <Notice tone="danger">{problem}</Notice>
            <Button type="button" variant="secondary" onClick={() => void load()}>
              {t('retry')}
            </Button>
          </>
        )}
        {returns ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm leading-6 text-muted">
                {returns.refusal === null && returns.deadline
                  ? t('deadline', { date: date(returns.deadline) })
                  : t(returns.refusal === 'not_delivered' ? 'notDelivered' : 'windowEnded')}
              </p>
              {canAsk ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setIsAsking(true);
                  }}
                >
                  {t('ask')}
                </Button>
              ) : null}
            </div>
            {returns.returns.length > 0 ? (
              <ul className="space-y-3">
                {returns.returns.map((summary) => (
                  <Case key={summary.id} summary={summary} onAnswered={() => void load()} />
                ))}
              </ul>
            ) : null}
          </>
        ) : null}
      </div>
      {isAsking && returns ? (
        <ReturnRequestIsland
          order={order}
          lines={returns.lines}
          onClose={() => {
            setIsAsking(false);
          }}
          onRequested={() => {
            setIsAsking(false);
            void load();
          }}
        />
      ) : null}
    </SectionCard>
  );
};
