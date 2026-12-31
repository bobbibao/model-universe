'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { LineIcon } from '@/components/icons/line-icon';
import { type HistoryTab, ServiceHistoryToolbar } from '@/features/services/components/service-history-toolbar';
import { ServiceTerms } from '@/features/services/components/service-terms';
import { useSession } from '@/features/session/components/session-provider';
import { idParam } from '@/lib/utils/search-params';
import { useRefusalText } from '@/hooks/use-refusal-text';
import { useShopFormat } from '@/hooks/use-shop-format';
import { useShownTime } from '@/hooks/use-shown-time';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { type IRequestCard, RequestCards } from './request-cards';
import { hasBasketDraft } from '../utils/basket-draft';
import { buybackStatusGroup, type RequestGroup } from '../utils/request-groups';
import { scrollToDetail } from '../utils/scroll-behavior';
import { type Buyback, type BuybackSummary, isTrade } from '../utils/trade-in';
import { useBuybackStatusText } from '../hooks/use-buyback-status-text';
import { usePages, useRequests } from '../hooks/use-requests';
import { BuybackDetail } from './buyback-detail';
import type { BuybackStep } from './buyback-steps';
import { ServiceBasket, useServiceBatch } from './service-basket';

const PAGE_SIZE = 6;
const GROUPS = ['active', 'action_needed', 'completed', 'closed'] as const satisfies readonly RequestGroup[];

type BuybackService = 'sell' | 'trade';
type ViewTab = 'requests' | 'new_request';

const readRequest = (requestId: number): Promise<Buyback> =>
  answerOf(visitorApi().GET('/api/v1/buyback/{requestId}', { params: { path: { requestId } } }));

const matches = ({ id, code, asset }: BuybackSummary, wanted: string): boolean =>
  [code, String(id), asset.name, asset.modelCode, asset.version].some((value) => value.toLowerCase().includes(wanted));

const useCards = (rows: readonly BuybackSummary[]): readonly IRequestCard[] => {
  const t = useTranslations('buyback');
  const statusText = useBuybackStatusText();
  const { money } = useShopFormat();
  const { date } = useShownTime();
  return rows.map((row) => {
    const { id, code, status, asset, createdAt, finalOffer, preliminaryOffer } = row;
    const offer = finalOffer ?? preliminaryOffer;
    return {
      ...{ id, code, status, name: asset.name, statusText: statusText(row) },
      kind: t(isTrade(row) ? 'list.kindTrade' : 'list.kindBuyback'),
      about: [asset.modelCode, date(createdAt)].filter(Boolean).join(' · '),
      price: offer
        ? { label: t(finalOffer ? 'list.finalShort' : 'list.quoteShort'), amount: money(offer.amountVnd) }
        : null,
      note: <span className="italic text-[10px] text-slate-400 shrink-0">{t('list.awaitingQuote')}</span>,
    };
  });
};

interface IViewTabsProps {
  readonly service: BuybackService;
  readonly count: number;
  readonly view: ViewTab;
  readonly onView: (view: ViewTab) => void;
}

const TAB_LOOKS = {
  shown: 'bg-white text-slate-900 shadow-xs dark:bg-boxdark dark:text-white',
  other: 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white',
} as const;
const TAB_CLASS =
  'flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-all max-[640px]:min-h-11 max-[640px]:flex-1 max-[640px]:justify-center';

const ViewTabs = ({ service, count, view, onView }: IViewTabsProps) => {
  const t = useTranslations('buyback');
  const lookOf = (tab: ViewTab): string => `${TAB_CLASS} ${TAB_LOOKS[view === tab ? 'shown' : 'other']}`;
  const showRequests = (): void => {
    onView('requests');
  };
  const showNew = (): void => {
    onView('new_request');
  };
  return (
    <div className="my-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-strokedark">
      <div className="inline-flex rounded-xl bg-slate-100 p-1 max-[640px]:flex max-[640px]:w-full dark:bg-meta-4">
        <button type="button" onClick={showRequests} aria-pressed={view === 'requests'} className={lookOf('requests')}>
          <span>{t('list.yourRequests')}</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
              view === 'requests'
                ? 'bg-slate-100 text-slate-950 dark:bg-slate-950 dark:text-slate-300'
                : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
            }`}
          >
            {count}
          </span>
        </button>
        <button type="button" onClick={showNew} aria-pressed={view === 'new_request'} className={lookOf('new_request')}>
          <span>{t(service === 'trade' ? 'list.newTrade' : 'list.newBuyback')}</span>
        </button>
      </div>
      {view === 'requests' && (
        <button
          type="button"
          onClick={showNew}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-slate-900 transition-colors max-[640px]:min-h-11"
        >
          <span>{t('list.newShort')}</span>
        </button>
      )}
      {view === 'new_request' && count > 0 && (
        <button
          type="button"
          onClick={showRequests}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 hover:underline dark:text-slate-400 max-[640px]:min-h-11"
        >
          <span>{t('list.backToRequests', { count })}</span>
        </button>
      )}
    </div>
  );
};

/** The four steps of the service and its terms, above the form. */
const Process = ({ service }: { readonly service: BuybackService }) => {
  const t = useTranslations('buyback');
  const tExperience = useTranslations('experience');
  const steps = ['submit', 'inspect', 'agree', service === 'trade' ? 'tradeDone' : 'getPaid'] as const;
  return (
    <>
      <ol
        className="my-6 grid grid-cols-2 gap-3 sm:grid-cols-4"
        aria-label={t(service === 'trade' ? 'tradeProcess' : 'process')}
      >
        {steps.map((step, index) => (
          <li
            className="mu-panel p-4 rounded-xl border border-slate-200/80 shadow-2xs dark:border-strokedark"
            key={step}
          >
            <span className="mu-eyebrow">0{index + 1}</span>
            <p className="mt-2 font-bold text-slate-900 dark:text-white">{t(`steps.${step}`)}</p>
          </li>
        ))}
      </ol>
      <ServiceTerms title={tExperience('serviceTerms')}>
        <p>{t('intro')}</p>
        <p className="font-semibold">{t('ownershipNote')}</p>
        <p>{t('codNote')}</p>
      </ServiceTerms>
    </>
  );
};

const NoRequests = ({ service, onNew }: { readonly service: BuybackService; readonly onNew: () => void }) => {
  const t = useTranslations('buyback');
  return (
    <div className="my-8 rounded-xl border border-dashed border-slate-200 bg-white p-10 text-center dark:border-strokedark dark:bg-boxdark">
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-meta-4">
        <LineIcon name="box" size={24} />
      </div>
      <h3 className="text-base font-bold text-slate-800 dark:text-white">
        {t(service === 'trade' ? 'tradeEmpty' : 'empty')}
      </h3>
      <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">{t('list.emptyHint')}</p>
      <button
        type="button"
        onClick={onNew}
        className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-slate-900 max-[640px]:min-h-11"
      >
        <span>{t('list.sendFirst')}</span>
      </button>
    </div>
  );
};

const NoMatch = ({ hasText, onClear }: { readonly hasText: boolean; readonly onClear: () => void }) => {
  const t = useTranslations('buyback');
  return (
    <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500 dark:border-strokedark dark:bg-boxdark dark:text-slate-400">
      <div className="flex justify-center text-slate-300 dark:text-slate-600 mb-2">
        <LineIcon name="search" size={28} />
      </div>
      <p className="font-semibold text-slate-700 dark:text-slate-300">{t('list.noMatch')}</p>
      <p className="mt-1 text-slate-400">{t('list.noMatchHint')}</p>
      {hasText && (
        <button
          type="button"
          onClick={onClear}
          className="mt-3 inline-block rounded-md bg-slate-100 px-3 py-1 max-[640px]:inline-flex max-[640px]:min-h-11 max-[640px]:items-center font-semibold text-slate-800 hover:bg-slate-200 dark:bg-meta-4 dark:text-slate-300"
        >
          {t('list.clearFilter')}
        </button>
      )}
    </div>
  );
};

const PickRequest = () => {
  const t = useTranslations('buyback');
  return (
    <div className="hidden lg:flex min-h-[400px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 p-12 text-center dark:border-strokedark dark:bg-meta-4/10">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-meta-4 dark:text-slate-500 mb-3">
        <LineIcon name="orders" size={24} />
      </div>
      <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">{t('list.pickTitle')}</h3>
      <p className="mt-1 text-xs text-slate-400 max-w-xs">{t('list.pickHint')}</p>
    </div>
  );
};

interface IRequestsProps {
  readonly rows: readonly BuybackSummary[];
  readonly selected: Buyback | null;
  readonly isBusy: boolean;
  readonly onOpen: (id: number) => void;
  readonly take: (body: BuybackStep) => void;
}

/** The list with its search, and the open request beside it. */
const Requests = ({ rows, selected, isBusy, onOpen, take }: IRequestsProps) => {
  const t = useTranslations('buyback');
  const [text, setText] = useState('');
  const [tab, setTab] = useState<HistoryTab>('all');
  const countOf = (group: RequestGroup): number =>
    rows.filter((row) => buybackStatusGroup(row.status) === group).length;
  const [active, actionNeeded, completed, closed] = GROUPS.map(countOf);
  const counts = {
    ...{ all: rows.length, active: active ?? 0, action_needed: actionNeeded ?? 0 },
    ...{ completed: completed ?? 0, closed: closed ?? 0 },
  };
  const wanted = text.trim().toLowerCase();
  const found = rows.filter((row) => (tab === 'all' || buybackStatusGroup(row.status) === tab) && matches(row, wanted));
  const ids = found.map(({ id }) => id);
  const { page, pages, setPage, from, to } = usePages(ids, PAGE_SIZE, selected?.id);
  const cards = useCards(found.slice(from, to));

  return (
    <div className="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(330px,380px)_minmax(0,1fr)]">
      <div className="space-y-3 lg:sticky lg:top-24">
        <ServiceHistoryToolbar
          text={text}
          onText={(value) => {
            setText(value);
            setPage(1);
          }}
          tab={tab}
          onTab={(value) => {
            setTab(value);
            setPage(1);
          }}
          counts={counts}
          actionLabel={t('list.actionYou')}
        />
        {found.length === 0 ? (
          <NoMatch
            hasText={text !== ''}
            onClear={() => {
              setText('');
            }}
          />
        ) : (
          <RequestCards
            cards={cards}
            selectedId={selected?.id}
            isBusy={isBusy}
            onOpen={onOpen}
            showing={t('list.showing', { from: from + 1, to, total: found.length })}
            pageText={t('list.page', { page, pages })}
            page={page}
            pages={pages}
            onPage={setPage}
            previousLabel={t('list.prev')}
            nextLabel={t('list.next')}
          />
        )}
      </div>
      {selected ? <BuybackDetail request={selected} isBusy={isBusy} take={take} /> : <PickRequest />}
    </div>
  );
};

const Workspace = ({ accountId, service }: { readonly accountId: number; readonly service: BuybackService }) => {
  const t = useTranslations('buyback');
  const common = useTranslations('common');
  const statusText = useBuybackStatusText();
  const search = useSearchParams();
  const productId = idParam(search.get('mau') ?? undefined);
  const linkedId = idParam(search.get('yeucau') ?? undefined);
  const [view, setView] = useState<ViewTab>(
    productId !== null || (linkedId === null && hasBasketDraft(accountId, service)) ? 'new_request' : 'requests',
  );

  const list = useCallback(async (): Promise<readonly BuybackSummary[]> => {
    const requests = await answerOf(visitorApi().GET('/api/v1/buyback'));
    return requests.filter((request) => isTrade(request) === (service === 'trade'));
  }, [service]);
  const calls = useMemo(() => ({ list, read: readRequest }), [list]);
  const { rows, selected, isLoading, isBusy, error, hasFailed, load, open, step } = useRequests(calls, linkedId);
  const selectedId = selected?.id;

  useEffect(() => {
    if (selectedId !== undefined) scrollToDetail('buyback-detail');
  }, [selectedId]);
  useEffect(() => {
    if (linkedId !== null) setView('requests');
  }, [linkedId]);

  const take = (body: BuybackStep): void => {
    if (selectedId === undefined) return;
    const params = { path: { requestId: selectedId } };
    void step(
      () => answerOf(visitorApi().POST('/api/v1/buyback/{requestId}/actions', { params, body })),
      (request) => t('updated', { status: statusText(request) }),
    );
  };
  const showNew = (): void => {
    setView('new_request');
  };
  const onSent = useCallback(
    (isAll: boolean) => {
      void load();
      if (isAll) setView('requests');
    },
    [load],
  );
  const batch = useServiceBatch(service, onSent);

  return (
    <>
      {error !== undefined && (
        <div
          role="alert"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/60 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200"
        >
          <p>{error}</p>
          <button type="button" className="mu-button" onClick={() => void load()}>
            {common('retry')}
          </button>
        </div>
      )}
      <ViewTabs service={service} count={rows.length} view={view} onView={setView} />
      {view === 'new_request' && (
        <div className="space-y-6">
          <Process service={service} />
          <ServiceBasket service={service} productId={productId} batch={batch} />
        </div>
      )}
      {view === 'requests' && isLoading && !hasFailed && rows.length === 0 && (
        <p className="mu-note my-8" role="status">
          {common('loading')}
        </p>
      )}
      {view === 'requests' && !isLoading && !hasFailed && rows.length === 0 && (
        <NoRequests service={service} onNew={showNew} />
      )}
      {view === 'requests' && rows.length > 0 && (
        <Requests rows={rows} selected={selected} isBusy={isBusy} onOpen={(id) => void open(id)} take={take} />
      )}
    </>
  );
};

export interface IBuybackWorkspaceProps {
  readonly service: BuybackService;
  /** For who is not signed in. */
  readonly guest: ReactNode;
}

/** Sells a unit to the shop, or trades it for a product: what was sent, and the form for more. */
export const BuybackWorkspace = ({ service, guest }: IBuybackWorkspaceProps) => {
  const common = useTranslations('common');
  const refusalText = useRefusalText();
  const { account, status, error, refresh } = useSession();
  // Another person in the same tab starts with empty forms.
  if (account) return <Workspace key={account.id} accountId={account.id} service={service} />;
  if (status === 'failed') {
    return (
      <div
        role="alert"
        className="my-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/60 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200"
      >
        <p>{refusalText(error)}</p>
        <button type="button" className="mu-button" onClick={() => void refresh()}>
          {common('retry')}
        </button>
      </div>
    );
  }
  return guest;
};
