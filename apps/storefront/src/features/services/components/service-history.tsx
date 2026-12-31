'use client';

import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { LineIcon } from '@/components/icons/line-icon';
import { Modal } from '@/components/dialogs/modal';
import { useAccountProblem } from '@/features/account/hooks/use-account-problem';
import { useSession } from '@/features/session/components/session-provider';
import {
  type Buyback,
  type BuybackSummary,
  isTrade,
  type PawnSummary,
  requestPath,
  type TradeInService,
} from '@/features/trade-in/utils/trade-in';
import { buybackGroupOf, type RequestGroup, pawnGroupOf } from '@/features/trade-in/utils/request-groups';
import { useBuybackStatusText } from '@/features/trade-in/hooks/use-buyback-status-text';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/hooks/use-shop-format';
import { useShownTime } from '@/hooks/use-shown-time';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';
import { ServiceStatusBadge } from './service-status-badge';
import { ServiceTimeline } from './service-timeline';
import type { ServiceStatus } from '../utils/service-status';
import { MediaGallery } from './media-gallery';

const PAGE_SIZE = 9;
const SERVICES = ['all', 'sell', 'trade', 'pawn'] as const;
const GROUPS = ['all', 'active', 'action_needed', 'completed', 'closed'] as const;

interface IServiceItem {
  readonly id: number;
  readonly service: TradeInService;
  readonly code: string;
  readonly status: ServiceStatus;
  readonly statusText: string;
  readonly group: RequestGroup;
  readonly asset: BuybackSummary['asset'];
  readonly createdAt: string;
  readonly offer: {
    readonly label: 'tradeYouPay' | 'tradeShopPays' | 'final' | 'preliminary' | 'pawnPrincipal';
    readonly amountVnd: number;
  } | null;
}

/** A trade shows who pays the difference; a sale shows the quoted price. */
const offerOf = ({ finalOffer, preliminaryOffer, tradeQuote }: BuybackSummary): IServiceItem['offer'] => {
  const differenceVnd = tradeQuote?.differenceVnd ?? null;
  if (differenceVnd !== null)
    return { label: differenceVnd > 0 ? 'tradeYouPay' : 'tradeShopPays', amountVnd: Math.abs(differenceVnd) };
  if (finalOffer) return { label: 'final', amountVnd: finalOffer.amountVnd };
  return preliminaryOffer ? { label: 'preliminary', amountVnd: preliminaryOffer.amountVnd } : null;
};

interface IRequests {
  readonly buybacks: readonly BuybackSummary[];
  readonly pawns: readonly PawnSummary[];
}
const NO_REQUESTS: IRequests = { buybacks: [], pawns: [] };

/** The newest first. */
const useItems = ({ buybacks, pawns }: IRequests): readonly IServiceItem[] => {
  const tPawn = useTranslations('pawn');
  const buybackStatusText = useBuybackStatusText();
  return [
    ...buybacks.map((request): IServiceItem => {
      const { id, status, asset, createdAt } = request;
      return {
        ...{ id, status, asset, createdAt, code: `TM${String(id)}` },
        service: isTrade(request) ? 'trade' : 'sell',
        statusText: buybackStatusText(request),
        group: buybackGroupOf(request),
        offer: offerOf(request),
      };
    }),
    ...pawns.map((contract): IServiceItem => {
      const { id, status, asset, createdAt, terms } = contract;
      return {
        ...{ id, status, asset, createdAt, code: `#${String(id)}`, service: 'pawn' },
        statusText: tPawn(`status.${status}`),
        group: pawnGroupOf(contract),
        offer: terms ? { label: 'pawnPrincipal', amountVnd: terms.principalVnd } : null,
      };
    }),
  ].toSorted((one, other) => other.createdAt.localeCompare(one.createdAt));
};

const requestsOf = async (
  problemText: (error: unknown) => string,
): Promise<{ readonly data: IRequests | null; readonly problem: string | undefined }> => {
  const api = visitorApi();
  const [buybacksResult, pawnsResult] = await Promise.allSettled([
    answerOf(api.GET('/api/v1/buyback')),
    answerOf(api.GET('/api/v1/pawn')),
  ]);
  const buybacks = buybacksResult.status === 'fulfilled' ? buybacksResult.value : null;
  const pawns = pawnsResult.status === 'fulfilled' ? pawnsResult.value : null;
  const firstFailure: unknown =
    buybacksResult.status === 'rejected'
      ? buybacksResult.reason
      : pawnsResult.status === 'rejected'
        ? pawnsResult.reason
        : undefined;
  const problem = firstFailure === undefined ? undefined : problemText(firstFailure);
  if (buybacks === null && pawns === null) return { data: null, problem };
  return { data: { buybacks: buybacks ?? [], pawns: pawns ?? [] }, problem };
};

/** Everything the customer offered to the shop: sold, traded or pawned. */
export const ServiceHistory = () => {
  const t = useTranslations('serviceHub');
  const tCommon = useTranslations('common');
  const { account } = useSession();
  const accountId = account?.id;
  const { money } = useShopFormat();
  const { date } = useShownTime();
  const problemText = useAccountProblem();
  const buybackStatusText = useBuybackStatusText();
  const [requests, setRequests] = useState<IRequests | null>(null);
  const [problem, setProblem] = useState<string>();
  const [isLoading, setIsLoading] = useState(false);
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [service, setService] = useState<(typeof SERVICES)[number]>('all');
  const [group, setGroup] = useState<(typeof GROUPS)[number]>('all');
  const [page, setPage] = useState(1);
  const [preview, setPreview] = useState<Buyback | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setProblem(undefined);
    const { data, problem: nextProblem } = await requestsOf(problemText);
    if (data !== null) setRequests(data);
    setProblem(nextProblem);
    setIsLoading(false);
  }, [problemText]);
  useEffect(() => {
    if (accountId !== undefined) void load();
    else {
      setRequests(null);
      setProblem(undefined);
    }
  }, [accountId, load]);

  const openPreview = async (id: number): Promise<void> => {
    if (previewId !== null) return;
    setPreviewId(id);
    setProblem(undefined);
    try {
      const request = await answerOf(
        visitorApi().GET('/api/v1/buyback/{requestId}', { params: { path: { requestId: id } } }),
      );
      setPreview(request);
    } catch (error) {
      setProblem(problemText(error));
    } finally {
      setPreviewId(null);
    }
  };

  const items = useItems(requests ?? NO_REQUESTS);
  const countOf = (wanted: RequestGroup): number => items.filter((item) => item.group === wanted).length;
  const wanted = text.trim().toLowerCase();
  const found = items.filter(
    (item) =>
      (service === 'all' || item.service === service) &&
      (group === 'all' || item.group === group) &&
      [item.code, String(item.id), item.asset.name, item.asset.modelCode, item.asset.version].some((value) =>
        value.toLowerCase().includes(wanted),
      ),
  );
  const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const from = (page - 1) * PAGE_SIZE;

  return (
    <section className="service-history-hub mt-12 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-strokedark dark:bg-boxdark sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5 dark:border-strokedark">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-slate-50 px-3 py-1 text-xs font-bold text-slate-900 dark:bg-slate-950/50 dark:text-slate-300">
            <LineIcon name="refresh" size={14} />
            <span className="uppercase">{t('eyebrow')}</span>
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-slate-900 sm:text-2xl dark:text-white">{t('title')}</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('subtitle')}</p>
        </div>

        {account && (
          <button
            type="button"
            onClick={() => void load()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs max-[640px]:min-h-11 hover:bg-slate-50 dark:border-strokedark dark:bg-meta-4 dark:text-slate-200"
          >
            <LineIcon name="refresh" size={14} />
            <span>{isLoading ? t('refreshing') : t('refresh')}</span>
          </button>
        )}
      </div>

      {!account ? (
        <div className="my-8 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center dark:border-strokedark dark:bg-meta-4/20">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white text-slate-400 shadow-xs dark:bg-boxdark">
            <LineIcon name="users" size={24} />
          </div>
          <h3 className="mt-3 text-base font-bold text-slate-800 dark:text-white">{t('guestTitle')}</h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">{t('guestBody')}</p>
          <div className="mt-4">
            <Link
              href="/auth/signin?redirect=/services"
              className="inline-flex items-center gap-2 rounded-xl bg-slate-800 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-slate-900"
            >
              <LineIcon name="users" size={16} />
              <span>{t('guestSignIn')}</span>
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 dark:border-strokedark dark:bg-meta-4/20">
              <span className="text-[13px] font-medium text-slate-400">{t('total')}</span>
              <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{items.length}</p>
            </div>
            <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3.5 dark:border-sky-950/40 dark:bg-sky-950/20">
              <span className="text-[13px] font-medium text-sky-700 dark:text-sky-400">{t('filters.active')}</span>
              <p className="mt-1 text-2xl font-black text-sky-800 dark:text-sky-300">{countOf('active')}</p>
            </div>
            <div className="rounded-xl border border-amber-100 bg-amber-50/60 p-3.5 dark:border-amber-950/40 dark:bg-amber-950/20">
              <span className="text-[13px] font-medium text-amber-700 dark:text-amber-400">
                {t('filters.action_needed')}
              </span>
              <p className="mt-1 text-2xl font-black text-amber-800 dark:text-amber-300">{countOf('action_needed')}</p>
            </div>
            <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3.5 dark:border-emerald-950/40 dark:bg-emerald-950/20">
              <span className="text-[13px] font-medium text-emerald-700 dark:text-emerald-400">
                {t('filters.completed')}
              </span>
              <p className="mt-1 text-2xl font-black text-emerald-800 dark:text-emerald-300">{countOf('completed')}</p>
            </div>
          </div>
          <div className="mt-6 space-y-3">
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                  <LineIcon name="search" size={16} />
                </span>
                <input
                  type="text"
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    setPage(1);
                  }}
                  placeholder={t('search')}
                  aria-label={t('search')}
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-8 text-xs text-slate-800 placeholder-slate-400 shadow-2xs focus:border-slate-800 focus:ring-2 focus:ring-slate-800/20 focus:outline-none dark:border-strokedark dark:bg-boxdark dark:text-white"
                />
                {text && (
                  <button
                    type="button"
                    onClick={() => {
                      setText('');
                      setPage(1);
                    }}
                    aria-label={t('clearSearch')}
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    ✕
                  </button>
                )}
              </div>
              <div className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-meta-4 max-[640px]:w-full">
                {SERVICES.map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={service === key}
                    onClick={() => {
                      setService(key);
                      setPage(1);
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all max-[640px]:min-h-11 max-[640px]:flex-1 ${
                      service === key
                        ? 'bg-white text-slate-900 shadow-2xs dark:bg-boxdark dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {t(`services.${key}`)}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs max-[640px]:flex-nowrap max-[640px]:gap-2 max-[640px]:overflow-x-auto max-[640px]:[scrollbar-width:none]">
              {GROUPS.map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={group === key}
                  onClick={() => {
                    setGroup(key);
                    setPage(1);
                  }}
                  className={`shrink-0 rounded-lg px-3 py-1.5 font-semibold whitespace-nowrap transition-all max-[640px]:min-h-11 ${
                    group === key
                      ? 'bg-slate-800 text-white shadow-xs ring-1 ring-slate-800'
                      : 'border border-slate-200/80 bg-slate-100 text-slate-700 hover:bg-slate-200/90 dark:border-strokedark dark:bg-meta-4/40 dark:text-slate-300 dark:hover:bg-meta-4'
                  }`}
                >
                  {t(`filters.${key}`)}
                </button>
              ))}
            </div>
          </div>
          {problem !== undefined && (
            <div
              role="alert"
              className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/50 p-4 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/20 dark:text-rose-300"
            >
              <p className="font-semibold">{problem}</p>
              <button
                type="button"
                onClick={() => void load()}
                disabled={isLoading}
                className="font-bold text-slate-900 underline max-[640px]:min-h-11 max-[640px]:px-2 dark:text-white"
              >
                {tCommon('retry')}
              </button>
            </div>
          )}
          <div className="mt-6">
            {requests === null && isLoading ? (
              <div className="rounded-xl border border-slate-200/80 bg-white p-8 text-center dark:border-strokedark dark:bg-boxdark">
                <p role="status" className="text-xs text-slate-500 dark:text-slate-400">
                  {tCommon('loading')}
                </p>
              </div>
            ) : requests === null ? null : found.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-10 text-center text-xs text-slate-500 dark:border-strokedark dark:bg-meta-4/10">
                <div className="mx-auto mb-2 text-slate-300 dark:text-slate-600">
                  <LineIcon name="box" size={32} />
                </div>
                <p className="font-semibold text-slate-700 dark:text-slate-300">
                  {items.length === 0 ? t('emptyTitle') : t('noMatchTitle')}
                </p>
                <p className="mt-1 text-slate-400">{items.length === 0 ? t('emptyHint') : t('noMatchHint')}</p>
                {items.length === 0 ? (
                  <div className="mt-4 flex flex-wrap justify-center gap-3">
                    <Link
                      href="/services/sell"
                      className="rounded-lg bg-slate-800 px-4 py-2 text-xs font-bold text-white hover:bg-slate-900"
                    >
                      {t('startSell')}
                    </Link>
                    <Link
                      href="/services/trade"
                      className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-strokedark dark:bg-boxdark dark:text-slate-200"
                    >
                      {t('startTrade')}
                    </Link>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setText('');
                      setService('all');
                      setGroup('all');
                      setPage(1);
                    }}
                    className="mt-3 font-semibold text-slate-800 hover:underline dark:text-slate-400"
                  >
                    {t('resetFilters')}
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500 mb-3">
                  <span>
                    {t('showing', {
                      from: from + 1,
                      to: Math.min(from + PAGE_SIZE, found.length),
                      total: found.length,
                    })}
                  </span>
                  {pages > 1 && <span>{t('page', { page, pages: pages })}</span>}
                </div>

                <div className="grid grid-cols-[minmax(0,1fr)] gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  {found.slice(from, from + PAGE_SIZE).map((item) => {
                    return (
                      <div
                        key={item.code}
                        className="group flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs transition-all duration-200 hover:border-slate-600/50 hover:shadow-md dark:border-strokedark dark:bg-boxdark"
                      >
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700 dark:bg-meta-4 dark:text-slate-200">
                                {item.code}
                              </span>
                              <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-meta-4 dark:text-slate-300">
                                {t(`services.${item.service}`)}
                              </span>
                            </div>
                            <ServiceStatusBadge status={item.status} label={item.statusText} />
                          </div>
                          <h3 className="mt-3 text-sm font-bold text-slate-900 group-hover:text-slate-800 transition-colors line-clamp-2 leading-snug dark:text-white">
                            {item.asset.name || t('assetFallback')}
                          </h3>
                          <p className="mt-1 text-xs text-slate-500 line-clamp-1 dark:text-slate-400">
                            {[item.asset.modelCode === item.asset.name ? '' : item.asset.modelCode, item.asset.version]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                          {item.offer && (
                            <div className="mt-3 flex items-baseline justify-between rounded-lg bg-slate-50 p-2 text-xs dark:bg-meta-4/20">
                              <span className="text-slate-500">{t(`offer.${item.offer.label}`)}:</span>
                              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                {money(item.offer.amountVnd)}
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-strokedark">
                          <span className="text-[11px] text-slate-400">{date(item.createdAt)}</span>

                          <div className="flex items-center gap-2">
                            {item.service !== 'pawn' && (
                              <button
                                type="button"
                                disabled={previewId !== null}
                                onClick={() => void openPreview(item.id)}
                                className="rounded-md bg-slate-100 px-2.5 py-1 text-[13px] font-medium text-slate-700 hover:bg-slate-200 disabled:opacity-60 max-[640px]:min-h-11 max-[640px]:px-3 dark:bg-meta-4 dark:text-slate-200"
                              >
                                {previewId === item.id ? t('refreshing') : t('quickView')}
                              </button>
                            )}
                            <Link
                              href={requestPath(item.service, item.id)}
                              className="inline-flex items-center gap-1 font-bold text-slate-800 hover:underline max-[640px]:min-h-11 max-[640px]:px-1 dark:text-slate-400"
                            >
                              <span>{t('open')}</span>
                              <span>→</span>
                            </Link>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {pages > 1 && (
                  <div className="mt-6 flex items-center justify-between max-[640px]:gap-3 max-[640px]:[&>button]:flex-1 border-t border-slate-100 pt-4 text-xs dark:border-strokedark">
                    <button
                      type="button"
                      onClick={() => {
                        setPage((p) => Math.max(1, p - 1));
                      }}
                      disabled={page === 1}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 max-[640px]:min-h-11 disabled:opacity-30 disabled:pointer-events-none dark:border-strokedark dark:bg-boxdark dark:text-slate-300 dark:hover:bg-meta-4"
                    >
                      ← {t('prev')}
                    </button>
                    <div className="flex items-center gap-1.5 max-[640px]:hidden">
                      {Array.from({ length: pages }, (_, index) => index + 1).map((key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => {
                            setPage(key);
                          }}
                          className={`min-w-[32px] rounded-lg px-2.5 py-1 font-bold transition-all max-[640px]:min-h-11 max-[640px]:min-w-11 ${
                            page === key
                              ? 'bg-slate-800 text-white shadow-2xs'
                              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-strokedark dark:bg-boxdark dark:text-slate-300 dark:hover:bg-meta-4'
                          }`}
                        >
                          {key}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPage((p) => Math.min(pages, p + 1));
                      }}
                      disabled={page === pages}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 max-[640px]:min-h-11 disabled:opacity-30 disabled:pointer-events-none dark:border-strokedark dark:bg-boxdark dark:text-slate-300 dark:hover:bg-meta-4"
                    >
                      {t('next')} →
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
      {preview && (
        <Modal
          onClose={() => {
            setPreview(null);
          }}
          title={t('modalTitle', { code: `TM${preview.id}`, name: preview.asset.name || t('assetFallback') })}
          size="lg"
        >
          <div className="space-y-5 p-1 max-h-[75vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                TM{preview.id}
              </span>
              <ServiceStatusBadge status={preview.status} label={buybackStatusText(preview)} size="md" />
            </div>
            <ServiceTimeline status={preview.status} events={preview.events} />
            <MediaGallery
              files={preview.evidence}
              title={t('customerMedia.title')}
              subtitle={t('customerMedia.subtitle')}
              badge={t('customerMedia.badge')}
            />
            {preview.inspectionEvidence.length > 0 && (
              <MediaGallery
                files={preview.inspectionEvidence}
                title={t('shopMedia.title')}
                subtitle={t('shopMedia.subtitle')}
                badge={t('shopMedia.badge')}
              />
            )}
            <div className="flex justify-end pt-3 border-t border-slate-100">
              <Link href={requestPath(isTrade(preview) ? 'trade' : 'sell', preview.id)} className="mu-button">
                {t('openFull')} →
              </Link>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
};
