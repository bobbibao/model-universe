import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Order } from '@/features/orders/utils/order';
import { ShopChannels } from '@/features/orders/components/unboxing-notice';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { useShopFormat } from '@/hooks/use-shop-format';
import { useShownTime } from '@/hooks/use-shown-time';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import type { OrderReturns, ReturnSummary } from '../utils/return';
import { EvidenceAnswer } from './evidence-answer';
import { ReturnCasePanel } from './return-case-panel';
import { ReturnRequest } from './return-request';

const TONES: Readonly<Record<ReturnSummary['stage'], string>> = {
  waiting: 'bg-warning/10 text-warning',
  evidence: 'bg-warning/10 text-warning',
  confirmed: 'bg-cyan-50 text-cyan-900',
  offered: 'bg-warning/10 text-warning',
  revise: 'bg-cyan-50 text-cyan-900',
  accepted: 'bg-cyan-50 text-cyan-900',
  resolved: 'bg-success/10 text-success',
  rejected: 'bg-danger/10 text-danger',
};

const CaseBadge = ({ stage }: Pick<ReturnSummary, 'stage'>) => {
  const t = useTranslations('returns');
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${TONES[stage]}`}>
      {t(`stage.${stage}`)}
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
  const { id, code, stage, createdAt, lines, status, adminNote, isOpenedByShop, evidenceRequest } = summary;
  return (
    <div className="mt-3 rounded border border-stroke p-3 text-sm dark:border-store-card">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span>
          {code === null ? t('case', { id }) : <strong>{t('complaint', { code })}</strong>} · {date(createdAt)}
        </span>
        <CaseBadge stage={stage} />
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
      {isOpenedByShop && <p className="mu-note mt-2">{t('openedByShop')}</p>}
      {stage === 'evidence' && evidenceRequest && (
        <EvidenceAnswer returnId={id} asked={evidenceRequest} onAnswered={onAnswered} />
      )}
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
  /** The form is open. */
  readonly isAsking: boolean;
  readonly onAsk: (isAsking: boolean) => void;
  readonly onChanged: () => Promise<void>;
}

/** The returns of a delivered order, and a new one while its time runs. */
export const OrderReturnsPanel = ({ order, isAsking, onAsk, onChanged }: IOrderReturnsPanelProps) => {
  const t = useTranslations('returns');
  const tCommon = useTranslations('common');
  const { short } = useShownTime();
  const problemText = useAccountProblem();
  const [returns, setReturns] = useState<OrderReturns>();
  const [problem, setProblem] = useState<string>();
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
              onAsk(true);
            }}
            className="rounded-md border border-brand-hover px-4 py-2 font-medium text-brand-hover hover:bg-brand hover:text-brand-ink"
          >
            {t('complain')}
          </button>
        )}
      </div>
      {returns.returns.map((summary) => (
        <Case key={summary.id} summary={summary} onAnswered={reload} />
      ))}
      {isOpen && isAsking && (
        <ReturnRequest
          order={order}
          lines={lines}
          onClose={() => {
            onAsk(false);
          }}
          onRequested={() => {
            onAsk(false);
            reload();
          }}
        />
      )}
    </div>
  );
};
