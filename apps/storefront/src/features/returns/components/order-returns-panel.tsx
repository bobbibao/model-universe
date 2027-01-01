import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Order } from '@/features/orders/utils/order';
import { ShopChannels } from '@/features/orders/components/unboxing-notice';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { useShopFormat } from '@/hooks/use-shop-format';
import { useShownTime } from '@/hooks/use-shown-time';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import type { OrderReturns, ReturnSummary } from '../utils/return';
import { ReturnCasePanel } from './return-case-panel';
import { ReturnRequest } from './return-request';

const TONES = {
  REQUESTED: 'bg-warning/10 text-warning',
  RECEIVED: 'bg-success/10 text-success',
  REJECTED: 'bg-danger/10 text-danger',
} as const;

/** Until the shop makes an offer, how far its check got says more. */
const CaseBadge = ({ status, resolutionStatus }: ReturnSummary) => {
  const t = useTranslations('returns');
  const tSupport = useTranslations('supportResolution');
  if (resolutionStatus !== null && resolutionStatus !== 'pending')
    return (
      <span className="rounded-full bg-cyan-50 px-3 py-1 text-xs font-semibold text-cyan-900">
        {tSupport(`state.${resolutionStatus}`)}
      </span>
    );
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${TONES[status]}`}>
      {t(`status.${status}`)}
    </span>
  );
};

interface ICaseProps {
  readonly summary: ReturnSummary;
  readonly onAnswered: () => void;
}

const Case = ({ summary, onAnswered }: ICaseProps) => {
  const t = useTranslations('returns');
  const tCommon = useTranslations('common');
  const { money } = useShopFormat();
  const { date } = useShownTime();
  const [isOpen, setIsOpen] = useState(false);
  const { id, createdAt, lines, status, adminNote } = summary;
  return (
    <div className="mt-3 rounded border border-stroke p-3 text-sm dark:border-store-card">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span>
          {t('case', { id })} · {date(createdAt)}
        </span>
        <CaseBadge {...summary} />
      </div>
      <ul className="flex flex-col gap-1">
        {lines.map(({ id: lineId, productName, quantity, reason, refundAmountVnd }) => (
          <li key={lineId}>
            {productName} × {quantity} · {t(`reasons.${reason}`)}
            {refundAmountVnd !== null && status === 'RECEIVED' && (
              <span className="font-medium"> · {t('proposedRefund', { amount: money(refundAmountVnd) })}</span>
            )}
          </li>
        ))}
      </ul>
      {status === 'REJECTED' && adminNote && (
        <p className="mt-2 text-danger">{t('rejection', { reason: adminNote })}</p>
      )}
      <button
        type="button"
        className="mu-button mu-button-secondary mt-4"
        aria-expanded={isOpen}
        onClick={() => {
          setIsOpen(!isOpen);
        }}
      >
        {tCommon('details')}
      </button>
      {isOpen && <ReturnCasePanel returnId={id} onAnswered={onAnswered} />}
    </div>
  );
};

export interface IOrderReturnsPanelProps {
  readonly order: Order;
  readonly onChanged: () => Promise<void>;
}

/** The returns of a delivered order, and a new one while its time runs. */
export const OrderReturnsPanel = ({ order, onChanged }: IOrderReturnsPanelProps) => {
  const t = useTranslations('returns');
  const tCommon = useTranslations('common');
  const { short } = useShownTime();
  const problemText = useAccountProblem();
  const [returns, setReturns] = useState<OrderReturns>();
  const [problem, setProblem] = useState<string>();
  const [isAsking, setIsAsking] = useState(false);
  const requestId = useRef(0);
  const orderId = order.id;

  const load = useCallback(async (): Promise<void> => {
    const ticket = ++requestId.current;
    setProblem(undefined);
    const params = { path: { orderId } };
    try {
      const answer = await answerOf(visitorApi().GET('/api/v1/returns/orders/{orderId}', { params }));
      if (ticket === requestId.current) setReturns(answer);
    } catch (error) {
      if (ticket === requestId.current) setProblem(problemText(error));
    }
  }, [orderId, problemText]);

  useEffect(() => {
    void load();
    return () => {
      requestId.current += 1;
    };
  }, [load]);

  const reload = (): void => {
    Promise.all([load(), onChanged()]).catch(() => undefined);
  };

  if (!returns) {
    if (problem === undefined) return null;
    return (
      <div className="mt-6 space-y-2 border-t border-stroke pt-4 dark:border-store-card" role="alert">
        <h3 className="font-semibold">{t('title')}</h3>
        <p className="text-sm text-danger">{problem}</p>
        <button
          type="button"
          className="mu-button mu-button-secondary"
          onClick={() => {
            void load();
          }}
        >
          {tCommon('retry')}
        </button>
      </div>
    );
  }
  const { refusal, deadline, lines } = returns;
  const isOpen = refusal === null;
  return (
    <div className="mt-6 border-t border-stroke pt-4 dark:border-store-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">{t('title')}</h3>
          <p className="text-sm text-body dark:text-store-muted">
            {isOpen && deadline ? t('deadline', { time: short(deadline) }) : t('windowClosed')}
          </p>
          {isOpen ? null : <ShopChannels className="mt-3" />}
        </div>
        {isOpen && lines.some(({ returnable }) => returnable > 0) && (
          <button
            type="button"
            onClick={() => {
              setIsAsking(true);
            }}
            className="rounded-md border border-brand-hover px-4 py-2 font-medium text-brand-hover hover:bg-brand hover:text-brand-ink"
          >
            {t('request')}
          </button>
        )}
      </div>
      {returns.returns.map((summary) => (
        <Case key={summary.id} summary={summary} onAnswered={reload} />
      ))}
      {isAsking && (
        <ReturnRequest
          order={order}
          lines={lines}
          onClose={() => {
            setIsAsking(false);
          }}
          onRequested={() => {
            setIsAsking(false);
            reload();
          }}
        />
      )}
    </div>
  );
};
