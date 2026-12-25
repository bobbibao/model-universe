'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import type { IRefundRequest } from '@/features/requests/refund';
import { ServiceEmpty } from '@/features/services/components/service-empty';
import { useSession } from '@/features/session/islands/session-provider.island';
import type { AnswerOf } from '@/lib/api-answer';
import { idParam } from '@/lib/search-params';
import { useShopFormat } from '@/lib/use-shop-format';
import { useShownTime } from '@/lib/use-shown-time';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { type IRequestCard, RequestCards } from '../components/request-cards';
import { scrollToDetail } from '../scroll-behavior';
import { isPawnRunning, type Pawn, type PawnSummary } from '../trade-in';
import { type IRequestCalls, usePages, useRequests } from '../use-requests';
import type { DisposalDecision } from './pawn-disposal.island';
import { PawnDetailIsland } from './pawn-detail.island';
import type { PawnStep } from './pawn-steps.island';
import { ServiceBasketIsland } from './service-basket.island';

const PAGE_SIZE = 6;
/** What is owed grows while the page is open. */
const REFRESH_MS = 60_000;
const NOTICES = 50;

type Notice = AnswerOf<'/api/v1/notifications'>['items'][number];

const CALLS: IRequestCalls<PawnSummary, Pawn> = {
  list: () => answerOf(visitorApi().GET('/api/v1/pawn')),
  read: (contractId) => answerOf(visitorApi().GET('/api/v1/pawn/{contractId}', { params: { path: { contractId } } })),
};

const useCards = (rows: readonly PawnSummary[]): readonly IRequestCard[] => {
  const t = useTranslations('pawn');
  const { money } = useShopFormat();
  const { date } = useShownTime();
  return rows.map(({ id, status, asset, createdAt, isOverdue, terms }) => ({
    ...{ id, code: `#${String(id)}`, kind: t('kindBadge'), status, statusText: t(`status.${status}`) },
    name: asset.name,
    about: [asset.modelCode, date(createdAt)].filter(Boolean).join(' · '),
    price: terms ? { label: t('limit'), amount: money(terms.principalVnd) } : null,
    note: isOverdue ? (
      <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 shrink-0">
        {t('overdueCustomerShort')}
      </span>
    ) : (
      <span className="text-[10px] text-slate-400 italic shrink-0">{t('awaitingQuote')}</span>
    ),
  }));
};

/** What the shop wrote about due dates. The page works without them. */
const useDueNotices = () => {
  const [notices, setNotices] = useState<readonly Notice[]>([]);
  const load = useCallback(async (): Promise<void> => {
    try {
      const query = { perPage: NOTICES };
      const { items } = await answerOf(visitorApi().GET('/api/v1/notifications', { params: { query } }));
      setNotices(items.filter(({ kind }) => kind === 'pawn_due' || kind === 'pawn_overdue'));
    } catch {
      setNotices([]);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return notices;
};

const DueNotices = ({ onOpen }: { readonly onOpen: (id: number) => void }) => {
  const t = useTranslations('pawn');
  const { short } = useShownTime();
  return useDueNotices().map(({ id, entityId, kind, details: { days, dueAt } }) =>
    typeof dueAt === 'string' ? (
      <button
        key={id}
        type="button"
        className="mu-panel mb-3 block w-full p-4 text-left"
        onClick={() => {
          onOpen(entityId);
        }}
      >
        {t(kind === 'pawn_overdue' ? 'overdueReminder' : 'dueReminder', {
          id: entityId,
          days: Number(days ?? 0),
          date: short(dueAt),
        })}
      </button>
    ) : null,
  );
};

const Workspace = () => {
  const t = useTranslations('pawn');
  const common = useTranslations('common');
  const search = useSearchParams();
  const linkedId = idParam(search.get('yeucau') ?? undefined);
  const { rows, selected, isBusy, hasFailed, load, open, refresh, step } = useRequests(CALLS, linkedId);
  const ids = useMemo(() => rows.map(({ id }) => id), [rows]);
  const { page, pages, setPage, from, to } = usePages(ids, PAGE_SIZE, selected?.id);
  const cards = useCards(rows.slice(from, to));
  const selectedId = selected?.id;
  const isGrowing = selected !== null && (isPawnRunning(selected) || selected.status === 'repaid');

  useEffect(() => {
    if (selectedId !== undefined) scrollToDetail('pawn-detail');
  }, [selectedId]);
  useEffect(() => {
    if (!isGrowing || isBusy || selectedId === undefined) return undefined;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh(selectedId);
    }, REFRESH_MS);
    return () => {
      clearInterval(timer);
    };
  }, [isGrowing, isBusy, selectedId, refresh]);

  const paramsOf = (contractId: number) => ({ path: { contractId } });
  const doneText = (action: PawnStep['action']) => (contract: Pawn) => {
    if (action === 'attach_contract') return t('contractSent');
    if (action === 'request_extension') return t('extensionSent');
    if (action === 'raise_dispute') return t('governance.saved');
    return t('updated', { status: t(`status.${contract.status}`) });
  };
  const detail = (contract: Pawn) => {
    const params = paramsOf(contract.id);
    const take = (body: PawnStep): void => {
      void step(
        () => answerOf(visitorApi().POST('/api/v1/pawn/{contractId}/actions', { params, body })),
        doneText(body.action),
      );
    };
    const sendEvidence = (evidenceIds: number[]): void => {
      const body = { expectedVersion: contract.version, evidenceIds };
      void step(
        () => answerOf(visitorApi().POST('/api/v1/pawn/{contractId}/condition-evidence', { params, body })),
        ({ status }) => t('updated', { status: t(`status.${status}`) }),
      );
    };
    const decide = (body: DisposalDecision): Promise<boolean> =>
      step(() => answerOf(visitorApi().POST('/api/v1/pawn/{contractId}/disposal/decision', { params, body })));
    const askRefund = async (body: IRefundRequest, requestKey: string): Promise<void> => {
      await answerOf(
        visitorApi().POST('/api/v1/pawn/{contractId}/credit-refund-request', {
          params: { ...params, header: { 'idempotency-key': requestKey } },
          body,
        }),
      );
      await refresh(contract.id);
    };
    return (
      <PawnDetailIsland
        contract={contract}
        isBusy={isBusy}
        take={take}
        onRefresh={() => void open(contract.id)}
        onEvidence={sendEvidence}
        onRefund={askRefund}
        onDecide={decide}
      />
    );
  };

  return (
    <>
      {hasFailed && (
        <button type="button" className="mu-button mb-5" onClick={() => void load()}>
          {common('retry')}
        </button>
      )}
      <ServiceBasketIsland
        service="pawn"
        productId={idParam(search.get('mau') ?? undefined)}
        onSent={() => void load()}
      />
      <DueNotices onOpen={(id) => void open(id)} />
      {!hasFailed && rows.length === 0 && <ServiceEmpty>{t('empty')}</ServiceEmpty>}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(330px,380px)_minmax(0,1fr)]">
        <div className="space-y-3 lg:sticky lg:top-24">
          {rows.length === 0 ? (
            <div className="space-y-2" />
          ) : (
            <RequestCards
              cards={cards}
              selectedId={selectedId}
              isBusy={isBusy}
              onOpen={(id) => void open(id)}
              showing={t('listShowing', { from: from + 1, to, total: rows.length })}
              pageText={t('listPage', { page, total: pages })}
              page={page}
              pages={pages}
              onPage={setPage}
              previousLabel={t('listPrev')}
              nextLabel={t('listNext')}
            />
          )}
        </div>
        {selected && detail(selected)}
      </div>
    </>
  );
};

export interface IPawnWorkspaceIslandProps {
  /** For who is not signed in. */
  readonly guest: ReactNode;
}

/** Borrows money on a unit: the form for a new one, and every contract with what is owed. */
export const PawnWorkspaceIsland = ({ guest }: IPawnWorkspaceIslandProps) => {
  const { account } = useSession();
  // Another person in the same tab starts with empty forms.
  return account ? <Workspace key={account.id} /> : guest;
};
