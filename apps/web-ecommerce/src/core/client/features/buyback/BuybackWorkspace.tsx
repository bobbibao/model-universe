'use client';

import { ServiceGuestPanel, ServiceHeader, ServiceTerms } from '@/components/Services/ServiceExperience';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Link from '@/i18n/navigation';
import Api from '@/core/client/api/Api';
import { showToast } from '@/shared/client/utils/toast';
import { useCurrentUser } from '@/shared/client/providers/CurrentUserProvider';
import { COLLECTIBLE_ASSET_FIELDS as ASSET_FIELDS } from './ConditionFields';
import ServiceBasket from './ServiceBasket';
import { useSearchParams } from 'next/navigation';
import ServiceConditionCasePanel from './ServiceConditionCasePanel';
import BuybackPricingSections from './BuybackPricingSections';
import { formatVND } from '@/shared/server/utils/utils';
import type { BuybackRequest } from '@/shared/types/buyback';
import { ListingSteps, TradeQuotePanel } from './BuybackListingSections';
import ServiceStatusBadge from '@/components/Services/ServiceStatusBadge';
import ServiceMediaGallery from '@/components/Services/ServiceMediaGallery';
import ServiceTimeline from '@/components/Services/ServiceTimeline';
import ServiceHistoryToolbar, { type ServiceFilterTab } from '@/components/Services/ServiceHistoryToolbar';
import AdminIcon from '@/components/Admin/AdminIcon';

// The buyback page (`sell`) and the trade page (`trade`) share the buyback request; a customer sees on each page only
// its own requests (a trade request carries the shop item), an admin sees them all.
const ADMIN_STATUS_WORDING = new Set(['awaiting_item', 'awaiting_acceptance']);
const tradeSide = (difference: number) => (difference > 0 ? 'customerPays' : difference < 0 ? 'shopPays' : 'even');

export default function BuybackWorkspace({
  admin = false,
  mode = 'sell',
}: {
  admin?: boolean;
  mode?: 'sell' | 'trade';
}) {
  const t = useTranslations('buyback'),
    common = useTranslations('common'),
    catalog = useTranslations('catalog'),
    locale = useLocale();
  const { user } = useCurrentUser();
  const [rows, setRows] = useState<BuybackRequest[]>([]),
    [selected, setSelected] = useState<BuybackRequest | null>(null);
  const [busy, setBusy] = useState(false),
    [failed, setFailed] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTab, setSelectedTab] = useState<ServiceFilterTab>('all');
  const root = admin ? '/admin/buyback' : '/buyback';
  // Two statuses are worded to the customer ("Chờ mô hình của bạn"); staff see their own wording for them.
  // A finished trade is settled both ways, so "paid, ownership transferred" would misread who paid; it gets its own word.
  // An accepted trade waits on whoever owes the difference, not on a "payout".
  const statusLabel = (status: string, request?: Pick<BuybackRequest, 'tradeQuote'>) =>
    request?.tradeQuote && status === 'completed'
      ? t('tradeCompleted')
      : request?.tradeQuote && status === 'awaiting_payout' && request.tradeQuote.differenceVnd !== null
        ? t(`${admin ? 'tradeAwaitingAdmin' : 'tradeAwaiting'}.${tradeSide(request.tradeQuote.differenceVnd)}`)
        : t(admin && ADMIN_STATUS_WORDING.has(status) ? `statusAdmin.${status}` : `status.${status}`);
  const searchParams = useSearchParams();
  const chosenModel = Number(searchParams.get('mau')) || null;
  // "Xem chi tiết" in the service history links here with ?yeucau=<id>: open that request once it is in the list.
  const linkedRequest = Number(searchParams.get('yeucau')) || null;
  const [linkedOpened, setLinkedOpened] = useState(false);
  const [activeViewTab, setActiveViewTab] = useState<'requests' | 'new_request'>(
    chosenModel ? 'new_request' : 'requests',
  );

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const all: BuybackRequest[] = (await Api.get(root)).data;
      setRows(admin ? all : all.filter((row) => (row.tradeProductId !== null) === (mode === 'trade')));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [admin, mode, root, user]);

  useEffect(() => {
    setRows([]);
    setSelected(null);
    void load();
  }, [load]);

  useEffect(() => {
    if (selected?.id && matchMedia('(max-width: 1023px)').matches)
      document.getElementById('buyback-detail')?.scrollIntoView({ block: 'start' });
  }, [selected?.id]);

  const open = async (id: number) => {
    setBusy(true);
    try {
      setSelected((await Api.get(`${root}/${id}`)).data);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (linkedOpened || !linkedRequest || !rows.some((row) => row.id === linkedRequest)) return;
    setLinkedOpened(true);
    setActiveViewTab('requests');
    Api.get(`${root}/${linkedRequest}`)
      .then((response) => setSelected(response.data))
      .catch(() => setFailed(true));
  }, [linkedOpened, linkedRequest, rows, root]);

  const post = async (endpoint: string, data: Record<string, unknown>) => {
    if (!selected) return;
    setBusy(true);
    try {
      const next: BuybackRequest = (
        await Api.post(`${root}/${selected.id}/${endpoint}`, { ...data, expectedVersion: selected.version })
      ).data;
      setSelected(next);
      // The page changes in place (often below the fold on a phone): say that it went through and where it stands now.
      showToast.success(t('updated', { status: statusLabel(next.status, next) }));
      await load();
    } catch {
      await open(selected.id);
    } finally {
      setBusy(false);
    }
  };

  const submitAction = (event: React.FormEvent<HTMLFormElement>, action: string, endpoint = 'actions') => {
    event.preventDefault();
    const form = new FormData(event.currentTarget),
      data: Record<string, unknown> = { ...Object.fromEntries(form), action };
    if (form.has('amountVnd')) data.amountVnd = Number(form.get('amountVnd'));
    for (const key of ['moneyVerified', 'handoverVerified']) if (form.has(key)) data[key] = true;
    if (action === 'send_item') data.inboundCod = false;
    void post(endpoint, data);
  };

  const detailsField = (
    <label className="mu-field">
      {t('details')}
      <textarea name="details" required maxLength={1500} />
    </label>
  );

  const referenceField = (
    <label className="mu-field">
      {t('tracking')}
      <input name="inboundReference" maxLength={255} required />
    </label>
  );

  const verifyHandover = (
    <label className="flex items-start gap-3 text-sm">
      <input name="handoverVerified" type="checkbox" required />
      {t('handoverVerified')}
    </label>
  );

  const button = (name: string) => (
    <button className="mu-button" disabled={busy}>
      {t(name)}
    </button>
  );

  // The tabs: requests waiting on the viewer (the shop on the admin page, the customer elsewhere), requests waiting on
  // the other side, completed and closed ones.
  const groups = useMemo(() => {
    const action = admin
      ? ['submitted', 'inspecting', 'reinspection_requested', 'awaiting_payout', 'returning']
      : ['need_more_evidence', 'quoted', 'awaiting_acceptance', 'returning'];
    const active = admin
      ? ['need_more_evidence', 'quoted', 'awaiting_item', 'awaiting_acceptance']
      : ['submitted', 'awaiting_item', 'inspecting', 'reinspection_requested', 'awaiting_payout'];
    return { action_needed: action, active, completed: ['completed'], closed: ['cancelled'] } as Record<
      Exclude<ServiceFilterTab, 'all'>,
      string[]
    >;
  }, [admin]);
  const counts = useMemo(
    () => ({
      all: rows.length,
      active: rows.filter((r) => groups.active.includes(r.status)).length,
      action_needed: rows.filter((r) => groups.action_needed.includes(r.status)).length,
      completed: rows.filter((r) => groups.completed.includes(r.status)).length,
      closed: rows.filter((r) => groups.closed.includes(r.status)).length,
    }),
    [rows, groups],
  );

  // Filtered rows by search and tab
  const filteredRows = useMemo(() => {
    let list = selectedTab === 'all' ? rows : rows.filter((r) => groups[selectedTab].includes(r.status));

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter((r) => {
        const idStr = `tm${r.id}`.toLowerCase();
        const rawId = String(r.id);
        const name = (r.asset?.name || '').toLowerCase();
        const code = (r.asset?.modelCode || '').toLowerCase();
        const ver = (r.asset?.version || '').toLowerCase();
        return (
          idStr.includes(q) ||
          rawId.includes(q) ||
          name.includes(q) ||
          code.includes(q) ||
          ver.includes(q)
        );
      });
    }
    return list;
  }, [rows, groups, selectedTab, searchQuery]);

  // Compact pagination (6 items per page) to prevent giant vertical scrolling
  const PAGE_SIZE = 6;
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedTab]);

  useEffect(() => {
    if (selected?.id && filteredRows.length > 0) {
      const idx = filteredRows.findIndex((r) => r.id === selected.id);
      if (idx !== -1) {
        const page = Math.floor(idx / PAGE_SIZE) + 1;
        setCurrentPage((prev) => (prev !== page ? page : prev));
      }
    }
  }, [selected?.id, filteredRows]);

  const totalPages = Math.ceil(filteredRows.length / PAGE_SIZE) || 1;
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, currentPage]);

  return (
    <section className={`service-workspace ${admin ? 'py-6' : 'mu-wrap py-12'}`}>
      <ServiceHeader
        service={admin ? 'sell' : mode}
        admin={admin}
        title={t(admin ? 'adminTitle' : mode === 'trade' ? 'tradeTitle' : 'title')}
      />

      {!user ? (
        <ServiceGuestPanel
          service={mode}
          signInHref={`/auth/signin?redirect=/services/${mode}`}
          signInLabel={t('signIn')}
        />
      ) : (
        <>
          {failed && (
            <button className="mu-button mb-5" onClick={() => void load()}>
              {common('retry')}
            </button>
          )}

          {/* User Service Navigation Tabs to eliminate vertical scrolling */}
          {!admin && (
            <div className="my-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-strokedark">
              <div className="inline-flex rounded-xl bg-slate-100 p-1 max-[640px]:flex max-[640px]:w-full dark:bg-meta-4">
                <button
                  type="button"
                  onClick={() => setActiveViewTab('requests')}
                  className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-all max-[640px]:min-h-11 max-[640px]:flex-1 max-[640px]:justify-center ${
                    activeViewTab === 'requests'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-boxdark dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <span>{t('list.yourRequests')}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      activeViewTab === 'requests'
                        ? 'bg-slate-100 text-slate-950 dark:bg-slate-950 dark:text-slate-300'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {rows.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveViewTab('new_request')}
                  className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-all max-[640px]:min-h-11 max-[640px]:flex-1 max-[640px]:justify-center ${
                    activeViewTab === 'new_request'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-boxdark dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  <span>{t(mode === 'trade' ? 'list.newTrade' : 'list.newBuyback')}</span>
                </button>
              </div>

              {activeViewTab === 'requests' ? (
                <button
                  type="button"
                  onClick={() => setActiveViewTab('new_request')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-slate-900 transition-colors max-[640px]:min-h-11"
                >
                  <span>{t('list.newShort')}</span>
                </button>
              ) : rows.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setActiveViewTab('requests')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 hover:underline dark:text-slate-400 max-[640px]:min-h-11"
                >
                  <span>{t('list.backToRequests', { count: rows.length })}</span>
                </button>
              ) : null}
            </div>
          )}

          {/* View Tab 1: New Request Intake Form & Guidelines */}
          {!admin && activeViewTab === 'new_request' && (
            <div className="space-y-6">
              <ol
                className="my-6 grid grid-cols-2 gap-3 sm:grid-cols-4"
                aria-label={t(mode === 'trade' ? 'tradeProcess' : 'process')}
              >
                {['submit', 'inspect', 'agree', mode === 'trade' ? 'tradeDone' : 'getPaid'].map((step, index) => (
                  <li className="mu-panel p-4 rounded-xl border border-slate-200/80 shadow-2xs dark:border-strokedark" key={step}>
                    <span className="mu-eyebrow">0{index + 1}</span>
                    <p className="mt-2 font-bold text-slate-900 dark:text-white">{t(`steps.${step}`)}</p>
                  </li>
                ))}
              </ol>

              <ServiceTerms>
                <p>{t('intro')}</p>
                <p className="font-semibold">{t('ownershipNote')}</p>
                <p>{t('codNote')}</p>
              </ServiceTerms>

              <ServiceBasket
                key={user.id}
                kind={mode}
                initialProductId={chosenModel}
                onSent={async (allSent) => {
                  await load();
                  // A request that failed stays in the form with its photos, so the form stays open.
                  if (allSent) setActiveViewTab('requests');
                }}
              />
            </div>
          )}

          {/* View Tab 2: Existing Requests Workspace (or Admin Mode) */}
          {(admin || activeViewTab === 'requests') && (
            <>
              {!failed && !rows.length && (
                <div className="my-8 rounded-xl border border-dashed border-slate-200 bg-white p-10 text-center dark:border-strokedark dark:bg-boxdark">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-meta-4">
                    <AdminIcon name="box" size={24} />
                  </div>
                  <h3 className="text-base font-bold text-slate-800 dark:text-white">
                    {t(mode === 'trade' && !admin ? 'tradeEmpty' : 'empty')}
                  </h3>
                  {!admin && (
                    <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                      {t('list.emptyHint')}
                    </p>
                  )}
                  {!admin && (
                    <button
                      type="button"
                      onClick={() => setActiveViewTab('new_request')}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-slate-900 max-[640px]:min-h-11"
                    >
                      <span>{t('list.sendFirst')}</span>
                    </button>
                  )}
                </div>
              )}

              {rows.length > 0 && (
                <div className="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(330px,380px)_minmax(0,1fr)]">
                  {/* Left Column: History & Search Toolbar + Requests List */}
                  <div className="space-y-3 lg:sticky lg:top-24">
                    <ServiceHistoryToolbar
                      searchQuery={searchQuery}
                      onSearchChange={setSearchQuery}
                      selectedTab={selectedTab}
                      onSelectTab={setSelectedTab}
                      counts={counts}
                      actionLabel={t(admin ? 'list.actionShop' : 'list.actionYou')}
                    />

                    {filteredRows.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500 dark:border-strokedark dark:bg-boxdark dark:text-slate-400">
                        <div className="flex justify-center text-slate-300 dark:text-slate-600 mb-2">
                          <AdminIcon name="search" size={28} />
                        </div>
                        <p className="font-semibold text-slate-700 dark:text-slate-300">{t('list.noMatch')}</p>
                        <p className="mt-1 text-slate-400">{t('list.noMatchHint')}</p>
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="mt-3 inline-block rounded-md bg-slate-100 px-3 py-1 max-[640px]:inline-flex max-[640px]:min-h-11 max-[640px]:items-center font-semibold text-slate-800 hover:bg-slate-200 dark:bg-meta-4 dark:text-slate-300"
                          >
                            {t('list.clearFilter')}
                          </button>
                        )}
                      </div>
                    ) : (
                      <>
                        {/* Summary & Page Info */}
                        <div className="flex items-center justify-between px-1 text-[11px] font-semibold text-slate-400">
                          <span>
                            {t('list.showing', {
                              from: (currentPage - 1) * PAGE_SIZE + 1,
                              to: Math.min(currentPage * PAGE_SIZE, filteredRows.length),
                              total: filteredRows.length,
                            })}
                          </span>
                          {totalPages > 1 && (
                            <span>
                              {t('list.page', { page: currentPage, pages: totalPages })}
                            </span>
                          )}
                        </div>

                        {/* Compact Card List */}
                        <div className="space-y-2">
                          {paginatedRows.map((row) => {
                            const isSelected = selected?.id === row.id;
                            const offer = row.finalOffer || row.preliminaryOffer;

                            return (
                              <button
                                key={row.id}
                                disabled={busy}
                                aria-pressed={isSelected}
                                onClick={() => void open(row.id)}
                                className={`group relative w-full text-left rounded-xl p-2.5 sm:p-3 transition-all duration-150 border ${
                                  isSelected
                                    ? 'border-2 border-slate-800 bg-slate-50/50 shadow-xs ring-2 ring-slate-800/15 dark:bg-slate-950/30 dark:border-slate-600'
                                    : 'border-slate-200/80 bg-white hover:border-slate-300 hover:shadow-2xs hover:bg-slate-50/50 dark:border-strokedark dark:bg-boxdark dark:hover:border-slate-500'
                                }`}
                              >
                                {/* Left active highlight bar */}
                                {isSelected && (
                                  <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r bg-slate-800 dark:bg-slate-400" />
                                )}

                                {/* Top row: TM badge + Mode Tag + Status badge */}
                                <div className="flex items-center justify-between gap-1.5 pl-1">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="font-mono text-[11px] font-black tracking-wide text-slate-950 bg-slate-100 dark:bg-slate-950 dark:text-slate-300 px-1.5 py-0.5 rounded border border-slate-200/80 dark:border-slate-900">
                                      TM{row.id}
                                    </span>
                                    <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded dark:bg-meta-4 dark:text-slate-300">
                                      {t(row.tradeProductId !== null ? 'list.kindTrade' : 'list.kindBuyback')}
                                    </span>
                                  </div>
                                  <ServiceStatusBadge status={row.status} label={statusLabel(row.status, row)} size="sm" />
                                </div>

                                {/* Middle Row: Model Name (single line truncated) */}
                                <h4 className="mt-1.5 pl-1 text-xs sm:text-sm font-bold text-slate-900 group-hover:text-slate-800 transition-colors truncate dark:text-white">
                                  {row.asset.name}
                                </h4>

                                {/* Bottom Row: Date / Model Code + Price */}
                                <div className="mt-1.5 pl-1 flex items-center justify-between text-[11px] text-slate-400">
                                  <span className="truncate max-w-[170px]">
                                    {row.asset.modelCode ? `${row.asset.modelCode} · ` : ''}{new Date(row.createdAt).toLocaleDateString(locale)}
                                  </span>
                                  {offer ? (
                                    <div className="flex items-baseline gap-1 shrink-0 ml-2">
                                      <span className="text-[9px] font-medium text-slate-400">
                                        {t(row.finalOffer ? 'list.finalShort' : 'list.quoteShort')}
                                      </span>
                                      <span className="font-bold text-emerald-600 dark:text-emerald-400 font-mono text-xs">
                                        {formatVND(offer.amountVnd, locale)}
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="italic text-[10px] text-slate-400 shrink-0">{t('list.awaitingQuote')}</span>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        {/* Compact Pagination Bar */}
                        {totalPages > 1 && (
                          <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs dark:border-strokedark/50 max-[640px]:gap-3 max-[640px]:[&>button]:min-h-11 max-[640px]:[&>button]:flex-1">
                            <button
                              type="button"
                              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                              disabled={currentPage === 1}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-30 disabled:pointer-events-none dark:border-strokedark dark:bg-boxdark dark:text-slate-300 dark:hover:bg-meta-4"
                            >
                              {t('list.prev')}
                            </button>
                            <div className="flex items-center gap-1 max-[640px]:hidden">
                              {Array.from({ length: totalPages }, (_, i) => i + 1)
                                .filter((page) => page === 1 || page === totalPages || Math.abs(page - currentPage) <= 1)
                                .map((page, idx, arr) => {
                                  const prev = arr[idx - 1];
                                  return (
                                    <React.Fragment key={page}>
                                      {prev && page - prev > 1 && <span className="px-0.5 text-slate-400">…</span>}
                                      <button
                                        type="button"
                                        onClick={() => setCurrentPage(page)}
                                        className={`min-w-[28px] rounded-lg px-2 py-1 text-xs font-bold transition-all ${
                                          currentPage === page
                                            ? 'bg-slate-800 text-white shadow-2xs'
                                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-strokedark dark:bg-boxdark dark:text-slate-300 dark:hover:bg-meta-4'
                                        }`}
                                      >
                                        {page}
                                      </button>
                                    </React.Fragment>
                                  );
                                })}
                            </div>
                            <button
                              type="button"
                              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                              disabled={currentPage === totalPages}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-30 disabled:pointer-events-none dark:border-strokedark dark:bg-boxdark dark:text-slate-300 dark:hover:bg-meta-4"
                            >
                              {t('list.next')}
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>

              {/* Right Column: Detail Panel */}
              {selected ? (
                <div
                  id="buyback-detail"
                  className="order-first min-w-0 scroll-mt-24 space-y-5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 lg:order-none dark:border-strokedark dark:bg-boxdark"
                >
                  {/* Header: the request, its model and the current price */}
                  <header className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">TM{selected.id}</span>
                        <span aria-hidden>·</span>
                        <span>{t(selected.tradeProductId !== null ? 'list.kindTrade' : 'list.kindBuyback')}</span>
                        <span aria-hidden>·</span>
                        <span>{new Date(selected.createdAt).toLocaleString(locale)}</span>
                        <ServiceStatusBadge status={selected.status} label={statusLabel(selected.status, selected)} size="sm" />
                      </div>
                      <h2 className="mt-1.5 text-lg font-semibold text-slate-900 dark:text-white">
                        {selected.asset.name}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {[
                          selected.asset.modelCode,
                          selected.asset.version,
                          selected.inboundReference ? t('list.tracking', { ref: selected.inboundReference }) : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      {admin && selected.customer && (
                        <p className="mt-1 flex flex-wrap gap-x-2 text-xs text-slate-600 dark:text-slate-300">
                          <span>Khách:</span>
                          <Link className="font-semibold underline" href={`/admin/customers/${selected.customer.id}`}>
                            {selected.customer.name}
                          </Link>
                          {selected.customer.phone && (
                            <a className="underline" href={`tel:${selected.customer.phone}`}>
                              {selected.customer.phone}
                            </a>
                          )}
                          <a className="break-all underline" href={`mailto:${selected.customer.email}`}>
                            {selected.customer.email}
                          </a>
                        </p>
                      )}
                    </div>
                    {(() => {
                      const offer = selected.finalOffer || selected.preliminaryOffer;
                      if (!offer) return null;
                      return (
                        <div className="text-right">
                          <span className="block text-xs text-slate-500 dark:text-slate-400">
                            {t(selected.finalOffer ? 'list.finalPrice' : 'list.firstPrice')}
                          </span>
                          <span className="font-mono text-xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                            {formatVND(offer.amountVnd, locale)}
                          </span>
                        </div>
                      );
                    })()}
                  </header>

                  <ServiceTimeline
                    status={selected.status}
                    events={selected.events}
                    mode={selected.tradeProductId !== null ? 'trade' : 'buyback'}
                  />

                  {/* The next step: what the viewer does now, with only the forms of this status */}
                  <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 dark:border-strokedark dark:bg-meta-4/20">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t('nextStep')}</h3>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                      {(() => {
                        const side = admin ? 'shop' : 'customer';
                        // A trade settles the difference D (either way, or none) and hands over the shop's kit; the
                        // buy-back wording ("the shop is paying you") would be wrong for it.
                        const difference = selected.tradeQuote?.differenceVnd;
                        if (
                          selected.tradeQuote &&
                          difference !== null &&
                          difference !== undefined &&
                          ['awaiting_acceptance', 'awaiting_payout'].includes(selected.status)
                        ) {
                          const way = difference > 0 ? 'customerPays' : difference < 0 ? 'shopPays' : 'even';
                          return t(
                            `nextTrade.${side}.${selected.status === 'awaiting_acceptance' ? 'awaiting_acceptance' : way}`,
                            { amount: formatVND(Math.abs(difference), locale) },
                          );
                        }
                        return t(`next.${side}.${selected.status}`);
                      })()}
                    </p>
                    <div className="mt-4 space-y-5 empty:hidden">
                      <BuybackPricingSections
                        key={`actions:${selected.id}:${selected.version}`}
                        part="actions"
                        selected={selected}
                        admin={admin}
                        busy={busy}
                        post={post}
                      />

                      {!admin && selected.status === 'quoted' && (
                        <form className="space-y-4" onSubmit={(event) => submitAction(event, 'send_item')}>
                          {referenceField}
                          <p className="mu-note">{t('codNote')}</p>
                          {button('sendItem')}
                        </form>
                      )}

                      {!admin && ['awaiting_acceptance', 'reinspection_requested'].includes(selected.status) && (
                        <div className="space-y-4">
                          <p className="mu-note">{t('acceptNote')}</p>
                          {selected.status === 'awaiting_acceptance' && (
                            <button
                              className="mu-button"
                              disabled={busy}
                              onClick={() => void post('actions', { action: 'accept' })}
                            >
                              {t('accept')}
                            </button>
                          )}
                          {/* The customer's own reason, worded to them, and a quieter button than "accept". */}
                          <form className="space-y-3" onSubmit={(event) => submitAction(event, 'reject')}>
                            <label className="mu-field">
                              {t('rejectReason')}
                              <textarea name="details" required maxLength={1500} />
                            </label>
                            <button className="mu-button-secondary" disabled={busy}>
                              {t('reject')}
                            </button>
                          </form>
                        </div>
                      )}

                      {!admin &&
                        selected.status === 'returning' &&
                        selected.returnTerms &&
                        !selected.returnTerms.accepted && (
                          <button
                            className="mu-button"
                            disabled={busy}
                            onClick={() => void post('actions', { action: 'accept_return' })}
                          >
                            {t('acceptReturn')}
                          </button>
                        )}

                      {admin && selected.status === 'awaiting_item' && (
                        <form className="space-y-4" onSubmit={(event) => submitAction(event, 'received')}>
                          {detailsField}
                          {verifyHandover}
                          {button('inspect')}
                        </form>
                      )}

                      {admin && selected.status === 'awaiting_payout' && (() => {
                        // A trade settles the difference D, which can flow either way, so the labels name who paid whom.
                        const D = selected.tradeQuote?.differenceVnd;
                        const way =
                          selected.tradeQuote && D !== undefined && D !== null
                            ? D > 0
                              ? 'customerPays'
                              : D < 0
                                ? 'shopPays'
                                : 'even'
                            : null;
                        const label = (key: string) => (way ? t(`tradeSettle.${way}.${key}`) : t(key));
                        return (
                        <form className="space-y-4" onSubmit={(event) => submitAction(event, 'payout', 'payout')}>
                          <p className="mu-note">{t(selected.tradeQuote ? 'tradeSettlementNote' : 'payoutNote')}</p>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <label className="mu-field">
                              {label('amount')}
                              <input
                                name="amountVnd"
                                type="number" inputMode="numeric"
                                step="1"
                                min={selected.tradeQuote ? 0 : 1}
                                required
                                defaultValue={
                                  selected.tradeQuote
                                    ? Math.abs(selected.tradeQuote.differenceVnd ?? 0)
                                    : selected.finalOffer?.amountVnd
                                }
                              />
                            </label>
                            <label className="mu-field">
                              {label('reference')}
                              <input name="externalReference" minLength={8} maxLength={128} required />
                            </label>
                          </div>
                          {detailsField}
                          <label className="flex items-start gap-3 text-sm">
                            <input name="moneyVerified" type="checkbox" required />
                            {label('moneyVerified')}
                          </label>
                          <button className="mu-button" disabled={busy}>
                            {label('pay')}
                          </button>
                        </form>
                        );
                      })()}

                      {admin && selected.status === 'returning' && !selected.returnTerms?.accepted && (
                        <form className="space-y-4" onSubmit={(event) => submitAction(event, 'return_offer')}>
                          {detailsField}
                          <p className="mu-note">{t('returnNote')}</p>
                          {button('returnTerms')}
                        </form>
                      )}

                      {admin && selected.status === 'returning' && selected.returnTerms?.accepted && (
                        <form className="space-y-4" onSubmit={(event) => submitAction(event, 'return_dispatched')}>
                          {referenceField}
                          {verifyHandover}
                          {button('returnDispatch')}
                        </form>
                      )}

                      {admin && (
                        <ListingSteps
                          key={`${selected.id}:${selected.version}`}
                          selected={selected}
                          busy={busy}
                          post={post}
                        />
                      )}
                    </div>
                    {!admin &&
                      ['submitted', 'need_more_evidence', 'quoted', 'awaiting_item', 'inspecting'].includes(
                        selected.status,
                      ) && (
                        <details className="mt-4 border-t border-slate-200 pt-3 dark:border-strokedark">
                          <summary className="cursor-pointer text-sm text-slate-600 dark:text-slate-300">
                            {t('cancelSection')}
                          </summary>
                          <form className="mt-3 space-y-4" onSubmit={(event) => submitAction(event, 'cancel')}>
                            {detailsField}
                            {button('cancelRequest')}
                          </form>
                        </details>
                      )}
                  </section>

                  {/* Pricing: the estimate, the declared/inspected condition and the condition combination */}
                  <section className="space-y-3">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t('pricing')}</h3>
                    <BuybackPricingSections
                      key={`info:${selected.id}:${selected.version}`}
                      part="info"
                      selected={selected}
                      admin={admin}
                      busy={busy}
                      post={post}
                    />
                    <ServiceConditionCasePanel
                      kind="buyback"
                      reviewNote={selected.conditionCaseReviewNote}
                      key={selected.id}
                      snapshot={selected.conditionCase}
                      status={selected.conditionCaseStatus}
                      admin={admin}
                      editable={[
                        'submitted',
                        'need_more_evidence',
                        'quoted',
                        'awaiting_item',
                        'inspecting',
                        'reinspection_requested',
                      ].includes(selected.status)}
                      busy={busy}
                      post={post}
                    />
                  </section>

                  {/* Quotes, the trade difference, the payment and the return terms, as one list */}
                  {(selected.preliminaryOffer ||
                    selected.finalOffer ||
                    selected.tradeQuote ||
                    selected.payout ||
                    selected.returnTerms) && (
                    <section className="space-y-3">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t('offers')}</h3>
                      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/90 dark:divide-strokedark dark:border-strokedark">
                        {(['preliminaryOffer', 'finalOffer'] as const).map((key) => {
                          const offer = selected[key];
                          if (!offer) return null;
                          return (
                            <div key={key} className="grid gap-1 p-3 text-sm sm:grid-cols-[160px_1fr]">
                              <span className="text-slate-500 dark:text-slate-400">{t(key)}</span>
                              <div>
                                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                                  {formatVND(offer.amountVnd, locale)}
                                </span>
                                {offer.details && (
                                  <p className="mt-0.5 whitespace-pre-line text-xs text-slate-600 dark:text-slate-300">
                                    {offer.details}
                                  </p>
                                )}
                                <p className="mt-0.5 text-xs text-slate-400">
                                  {t(key === 'preliminaryOffer' ? 'preliminaryNote' : 'finalNote')}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                        {selected.payout && (
                          <div className="grid gap-1 p-3 text-sm sm:grid-cols-[160px_1fr]">
                            <span className="text-slate-500 dark:text-slate-400">
                              {t(
                                selected.payout.direction === 'customer_pays'
                                  ? admin
                                    ? 'paidByCustomer'
                                    : 'paidByYou'
                                  : 'paid',
                              )}
                            </span>
                            <div>
                              <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                                {formatVND(selected.payout.amountVnd, locale)}
                              </span>
                              <p className="mt-0.5 break-all font-mono text-xs text-slate-500">
                                {selected.payout.externalReference} ·{' '}
                                {new Date(selected.payout.createdAt).toLocaleString(locale)}
                              </p>
                            </div>
                          </div>
                        )}
                        {selected.returnTerms && (
                          <div className="grid gap-1 p-3 text-sm sm:grid-cols-[160px_1fr]">
                            <span className="text-slate-500 dark:text-slate-400">{t('returnTerms')}</span>
                            <div className="text-xs text-slate-700 dark:text-slate-300">
                              <p className="whitespace-pre-line">{selected.returnTerms.details}</p>
                              <p className="mt-0.5 font-semibold">
                                {t(selected.returnTerms.accepted ? 'returnAccepted' : 'returnPending')}
                              </p>
                              {selected.returnTerms.tracking && (
                                <p className="mt-0.5 font-mono text-slate-500">{t('list.tracking', { ref: selected.returnTerms.tracking })}</p>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                      <TradeQuotePanel selected={selected} admin={admin} busy={busy} post={post} />
                    </section>
                  )}

                  {/* Photos and videos, and the declared details: folded, opened when needed */}
                  <details className="group rounded-xl border border-slate-200/90 dark:border-strokedark">
                    <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 text-sm font-semibold text-slate-900 dark:text-white [&::-webkit-details-marker]:hidden">
                      <span>{t('media')}</span>
                      <span className="ml-auto text-xs font-normal text-slate-500">
                        {t('list.files', { count: (selected.evidence?.length || 0) + (selected.inspectionEvidence?.length || 0) })}
                      </span>
                      <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" className="shrink-0 text-slate-400 transition-transform group-open:rotate-180"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
                    </summary>
                    <div className="space-y-4 border-t border-slate-100 p-4 dark:border-strokedark">
                      <ServiceMediaGallery
                        files={selected.evidence || []}
                        title={t('list.customerMedia')}
                        subtitle={t('list.customerMediaSub')}
                        badge={t('list.customerMediaBadge')}
                        emptyMessage={t('list.customerMediaEmpty')}
                      />
                      {selected.inspectionEvidence && selected.inspectionEvidence.length > 0 ? (
                        <ServiceMediaGallery
                          files={selected.inspectionEvidence}
                          title={t('list.shopMedia')}
                          subtitle={t('list.shopMediaSub')}
                          badge={t('list.shopMediaBadge')}
                          emptyMessage={t('list.shopMediaEmpty')}
                        />
                      ) : (
                        <p className="text-xs text-slate-500">
                          {t('list.shopMediaLater')}
                        </p>
                      )}
                    </div>
                  </details>

                  <details className="group rounded-xl border border-slate-200/90 dark:border-strokedark">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-slate-900 dark:text-white [&::-webkit-details-marker]:hidden">
                      <span>{t(admin ? 'declared' : 'customerDeclared')}</span>
                      <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" className="shrink-0 text-slate-400 transition-transform group-open:rotate-180"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
                    </summary>
                    <dl className="grid gap-x-6 gap-y-2 border-t border-slate-100 p-4 text-sm sm:grid-cols-2 dark:border-strokedark">
                      {ASSET_FIELDS.filter((key) => key !== 'name').map((key) => (
                        <div key={key} className="flex items-start justify-between gap-3">
                          <dt className="max-w-[55%] text-slate-500 dark:text-slate-400">{t(`asset.${key}`)}</dt>
                          <dd className="min-w-0 break-words text-right text-slate-800 dark:text-slate-200">
                            {key === 'assemblyState' ? catalog(selected.asset[key]) : selected.asset[key] || '—'}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </details>

                  {selected.productId && (
                    <Link
                      className="mu-button-secondary inline-flex"
                      href={admin ? `/admin/products/${selected.productId}` : `/shop/product/${selected.productId}`}
                    >
                      {t('listedModel')}
                    </Link>
                  )}
                </div>
              ) : (
                <div className="hidden lg:flex min-h-[400px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 p-12 text-center dark:border-strokedark dark:bg-meta-4/10">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-meta-4 dark:text-slate-500 mb-3">
                    <AdminIcon name="orders" size={24} />
                  </div>
                  <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300">
                    {t('list.pickTitle')}
                  </h3>
                  <p className="mt-1 text-xs text-slate-400 max-w-xs">
                    {t('list.pickHint')}
                  </p>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </>
  )}
</section>
  );
}
