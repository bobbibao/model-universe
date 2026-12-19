'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Link from '@/i18n/navigation';
import Api from '@/core/client/api/Api';
import { useCurrentUser } from '@/shared/client/providers/CurrentUserProvider';
import AdminIcon from '@/components/Admin/AdminIcon';
import ServiceStatusBadge from './ServiceStatusBadge';
import ServiceMediaGallery from './ServiceMediaGallery';
import ServiceTimeline from './ServiceTimeline';
import Modal from '@/components/Modal/Modal';
import { formatVND } from '@/shared/server/utils/utils';
import type { BuybackRequest } from '@/shared/types/buyback';
import type { PawnContract } from '@/shared/types/pawn';

type UnifiedServiceItem = {
  id: number;
  serviceType: 'sell' | 'trade' | 'pawn';
  status: string;
  assetName: string;
  modelCode: string;
  version: string;
  createdAt: string;
  offerAmountVnd: number | null;
  offerLabel: string | null;
  rawBuyback?: BuybackRequest;
  rawPawn?: PawnContract;
};

export default function ServiceHistoryHub() {
  const { user } = useCurrentUser();
  const locale = useLocale();
  const tBuyback = useTranslations('buyback');
  const tPawn = useTranslations('pawn');
  const t = useTranslations('serviceHub');

  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<UnifiedServiceItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [serviceFilter, setServiceFilter] = useState<'all' | 'sell' | 'trade' | 'pawn'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'action_needed' | 'completed' | 'closed'>('all');
  const [previewItem, setPreviewItem] = useState<UnifiedServiceItem | null>(null);
  const [hubPage, setHubPage] = useState(1);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [buybackRes, pawnRes] = await Promise.allSettled([
        Api.get('/buyback'),
        Api.get('/pawn'),
      ]);

      const unified: UnifiedServiceItem[] = [];

      if (buybackRes.status === 'fulfilled' && Array.isArray(buybackRes.value.data)) {
        buybackRes.value.data.forEach((row: BuybackRequest) => {
          const isTrade = row.tradeProductId !== null;
          const offer = row.finalOffer || row.preliminaryOffer;
          unified.push({
            id: row.id,
            serviceType: isTrade ? 'trade' : 'sell',
            status: row.status,
            assetName: row.asset?.name || '',
            modelCode: row.asset?.modelCode || '',
            version: row.asset?.version || '',
            createdAt: row.createdAt,
            // A trade shows who pays the difference; a sale shows the quoted price.
            offerAmountVnd:
              isTrade && row.tradeQuote?.differenceVnd != null
                ? Math.abs(row.tradeQuote.differenceVnd)
                : offer?.amountVnd ?? null,
            offerLabel:
              isTrade && row.tradeQuote?.differenceVnd != null
                ? row.tradeQuote.differenceVnd > 0
                  ? 'tradeYouPay'
                  : 'tradeShopPays'
                : row.finalOffer
                  ? 'final'
                  : row.preliminaryOffer
                    ? 'preliminary'
                    : null,
            rawBuyback: row,
          });
        });
      }

      if (pawnRes.status === 'fulfilled' && Array.isArray(pawnRes.value.data)) {
        pawnRes.value.data.forEach((row: PawnContract) => {
          unified.push({
            id: row.id,
            serviceType: 'pawn',
            status: row.status,
            assetName: row.asset?.name || '',
            modelCode: row.asset?.modelCode || '',
            version: row.asset?.version || '',
            createdAt: row.createdAt || row.custodyAt || '',
            offerAmountVnd: row.terms?.principalVnd || null,
            offerLabel: row.terms?.principalVnd ? 'pawnPrincipal' : null,
            rawPawn: row,
          });
        });
      }

      // Sort newest first
      unified.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setItems(unified);
    } catch {
      // Graceful fallback
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Which side each request waits on, matching the tabs on the service pages: a request the customer must act on
  // (send evidence, decide on a quote, pay a trade difference, collect a returned model) counts as theirs.
  // Same wording as the trade page: a finished trade is settled both ways, so "paid, ownership transferred" would misread who paid.
  const tradeSide = (difference: number) => (difference > 0 ? 'customerPays' : difference < 0 ? 'shopPays' : 'even');
  const buybackStatus = (item: UnifiedServiceItem) =>
    item.serviceType === 'trade' && item.status === 'completed'
      ? tBuyback('tradeCompleted')
      : item.serviceType === 'trade' &&
          item.status === 'awaiting_payout' &&
          item.rawBuyback?.tradeQuote?.differenceVnd != null
        ? tBuyback(`tradeAwaiting.${tradeSide(item.rawBuyback.tradeQuote.differenceVnd)}`)
        : tBuyback(`status.${item.status}`);
  const groupOf = useCallback((item: UnifiedServiceItem): 'active' | 'action_needed' | 'completed' | 'closed' => {
    if (item.serviceType === 'pawn') {
      if (['quoted', 'accepted', 'DUE_GRACE', 'OVERDUE_REVIEW'].includes(item.status)) return 'action_needed';
      if (['repaid', 'returned'].includes(item.status)) return 'completed';
      if (['cancelled', 'disposed'].includes(item.status)) return 'closed';
      return 'active';
    }
    const trade = item.rawBuyback?.tradeQuote;
    if (item.status === 'awaiting_payout' && trade?.status === 'accepted' && (trade.differenceVnd ?? 0) > 0)
      return 'action_needed';
    if (['need_more_evidence', 'quoted', 'awaiting_acceptance', 'returning'].includes(item.status)) return 'action_needed';
    if (item.status === 'completed') return 'completed';
    if (item.status === 'cancelled') return 'closed';
    return 'active';
  }, []);

  const counts = useMemo(
    () => ({
      total: items.length,
      active: items.filter((i) => groupOf(i) === 'active').length,
      actionNeeded: items.filter((i) => groupOf(i) === 'action_needed').length,
      completed: items.filter((i) => groupOf(i) === 'completed').length,
    }),
    [items, groupOf],
  );

  // Filtered
  const filteredItems = useMemo(() => {
    let list = items;

    if (serviceFilter !== 'all') {
      list = list.filter((i) => i.serviceType === serviceFilter);
    }

    if (statusFilter !== 'all') list = list.filter((i) => groupOf(i) === statusFilter);

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter((i) => {
        const idStr = `${i.serviceType === 'pawn' ? '#' : 'tm'}${i.id}`.toLowerCase();
        return (
          idStr.includes(q) ||
          String(i.id).includes(q) ||
          i.assetName.toLowerCase().includes(q) ||
          i.modelCode.toLowerCase().includes(q) ||
          i.version.toLowerCase().includes(q)
        );
      });
    }

    return list;
  }, [items, serviceFilter, statusFilter, searchQuery, groupOf]);

  const HUB_PAGE_SIZE = 9;
  useEffect(() => {
    setHubPage(1);
  }, [searchQuery, serviceFilter, statusFilter]);

  const totalHubPages = Math.ceil(filteredItems.length / HUB_PAGE_SIZE) || 1;
  const paginatedItems = useMemo(() => {
    const start = (hubPage - 1) * HUB_PAGE_SIZE;
    return filteredItems.slice(start, start + HUB_PAGE_SIZE);
  }, [filteredItems, hubPage]);

  return (
    <section className="service-history-hub mt-12 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-strokedark dark:bg-boxdark sm:p-8">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5 dark:border-strokedark">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-slate-50 px-3 py-1 text-xs font-bold text-slate-900 dark:bg-slate-950/50 dark:text-slate-300">
            <AdminIcon name="refresh" size={14} />
            <span className="uppercase">{t('eyebrow')}</span>
          </div>
          <h2 className="mt-2 text-xl font-extrabold text-slate-900 sm:text-2xl dark:text-white">
            {t('title')}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t('subtitle')}
          </p>
        </div>

        {user && (
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs max-[640px]:min-h-11 hover:bg-slate-50 dark:border-strokedark dark:bg-meta-4 dark:text-slate-200"
          >
            <AdminIcon name="refresh" size={14} />
            <span>{loading ? t('refreshing') : t('refresh')}</span>
          </button>
        )}
      </div>

      {!user ? (
        <div className="my-8 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center dark:border-strokedark dark:bg-meta-4/20">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white text-slate-400 shadow-xs dark:bg-boxdark">
            <AdminIcon name="users" size={24} />
          </div>
          <h3 className="mt-3 text-base font-bold text-slate-800 dark:text-white">
            {t('guestTitle')}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
            {t('guestBody')}
          </p>
          <div className="mt-4">
            <Link
              href="/auth/signin?redirect=/services"
              className="inline-flex items-center gap-2 rounded-xl bg-slate-800 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-slate-900"
            >
              <AdminIcon name="users" size={16} />
              <span>{t('guestSignIn')}</span>
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Quick Metrics Bar */}
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 dark:border-strokedark dark:bg-meta-4/20">
              <span className="text-[13px] font-medium text-slate-400">{t('total')}</span>
              <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{counts.total}</p>
            </div>
            <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3.5 dark:border-sky-950/40 dark:bg-sky-950/20">
              <span className="text-[13px] font-medium text-sky-700 dark:text-sky-400">{t('filters.active')}</span>
              <p className="mt-1 text-2xl font-black text-sky-800 dark:text-sky-300">{counts.active}</p>
            </div>
            <div className="rounded-xl border border-amber-100 bg-amber-50/60 p-3.5 dark:border-amber-950/40 dark:bg-amber-950/20">
              <span className="text-[13px] font-medium text-amber-700 dark:text-amber-400">{t('filters.action_needed')}</span>
              <p className="mt-1 text-2xl font-black text-amber-800 dark:text-amber-300">{counts.actionNeeded}</p>
            </div>
            <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3.5 dark:border-emerald-950/40 dark:bg-emerald-950/20">
              <span className="text-[13px] font-medium text-emerald-700 dark:text-emerald-400">{t('filters.completed')}</span>
              <p className="mt-1 text-2xl font-black text-emerald-800 dark:text-emerald-300">{counts.completed}</p>
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="mt-6 space-y-3">
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              {/* Search Box */}
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-slate-400">
                  <AdminIcon name="search" size={16} />
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('search')}
                  aria-label={t('search')}
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-8 text-xs text-slate-800 placeholder-slate-400 shadow-2xs focus:border-slate-800 focus:ring-2 focus:ring-slate-800/20 focus:outline-none dark:border-strokedark dark:bg-boxdark dark:text-white"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label={t('clearSearch')}
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* Service Type Switcher */}
              <div className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-meta-4 max-[640px]:w-full">
                {(['all', 'sell', 'trade', 'pawn'] as const).map((key) => ({ key, label: t(`services.${key}`) })).map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    aria-pressed={serviceFilter === s.key}
                    onClick={() => setServiceFilter(s.key)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all max-[640px]:min-h-11 max-[640px]:flex-1 ${
                      serviceFilter === s.key
                        ? 'bg-white text-slate-900 shadow-2xs dark:bg-boxdark dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Status Pills */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs max-[640px]:flex-nowrap max-[640px]:gap-2 max-[640px]:overflow-x-auto max-[640px]:[scrollbar-width:none]">
              {(['all', 'active', 'action_needed', 'completed', 'closed'] as const)
                .map((key) => ({ key, label: t(`filters.${key}`) }))
                .map((st) => (
                <button
                  key={st.key}
                  type="button"
                  aria-pressed={statusFilter === st.key}
                  onClick={() => setStatusFilter(st.key)}
                  className={`shrink-0 rounded-lg px-3 py-1.5 font-semibold whitespace-nowrap transition-all max-[640px]:min-h-11 ${
                    statusFilter === st.key
                      ? 'bg-slate-800 text-white shadow-xs ring-1 ring-slate-800'
                      : 'border border-slate-200/80 bg-slate-100 text-slate-700 hover:bg-slate-200/90 dark:border-strokedark dark:bg-meta-4/40 dark:text-slate-300 dark:hover:bg-meta-4'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {/* Items Grid */}
          <div className="mt-6">
            {filteredItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-10 text-center text-xs text-slate-500 dark:border-strokedark dark:bg-meta-4/10">
                <div className="mx-auto mb-2 text-slate-300 dark:text-slate-600">
                  <AdminIcon name="box" size={32} />
                </div>
                <p className="font-semibold text-slate-700 dark:text-slate-300">
                  {items.length === 0 ? t('emptyTitle') : t('noMatchTitle')}
                </p>
                <p className="mt-1 text-slate-400">
                  {items.length === 0 ? t('emptyHint') : t('noMatchHint')}
                </p>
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
                      setSearchQuery('');
                      setServiceFilter('all');
                      setStatusFilter('all');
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
                      from: (hubPage - 1) * HUB_PAGE_SIZE + 1,
                      to: Math.min(hubPage * HUB_PAGE_SIZE, filteredItems.length),
                      total: filteredItems.length,
                    })}
                  </span>
                  {totalHubPages > 1 && (
                    <span>
                      {t('page', { page: hubPage, pages: totalHubPages })}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-[minmax(0,1fr)] gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  {paginatedItems.map((item) => {
                    const serviceLabel = t(`services.${item.serviceType}`);
                    // Opens the service page with this request already selected.
                    const detailRoute = `/services/${item.serviceType}?yeucau=${item.id}`;

                    return (
                      <div
                        key={`${item.serviceType}-${item.id}`}
                        className="group flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs transition-all duration-200 hover:border-slate-600/50 hover:shadow-md dark:border-strokedark dark:bg-boxdark"
                      >
                        <div>
                          {/* Top Row: Service Badge + TM Code + Status Badge */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700 dark:bg-meta-4 dark:text-slate-200">
                                {item.serviceType === 'pawn' ? `#${item.id}` : `TM${item.id}`}
                              </span>
                              <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-meta-4 dark:text-slate-300">
                                {serviceLabel}
                              </span>
                            </div>
                            <ServiceStatusBadge
                              status={item.status}
                              label={
                                item.serviceType === 'pawn'
                                  ? tPawn(`status.${item.status}`)
                                  : buybackStatus(item)
                              }
                            />
                          </div>

                          {/* Model Title */}
                          <h3 className="mt-3 text-sm font-bold text-slate-900 group-hover:text-slate-800 transition-colors line-clamp-2 leading-snug dark:text-white">
                            {item.assetName || t('assetFallback')}
                          </h3>

                          {/* Subtitle / Model Code & Version */}
                          <p className="mt-1 text-xs text-slate-500 line-clamp-1 dark:text-slate-400">
                            {[item.modelCode !== item.assetName && item.modelCode, item.version].filter(Boolean).join(' · ')}
                          </p>

                          {/* Price Tag if available */}
                          {item.offerAmountVnd !== null && (
                            <div className="mt-3 flex items-baseline justify-between rounded-lg bg-slate-50 p-2 text-xs dark:bg-meta-4/20">
                              <span className="text-slate-500">{t(`offer.${item.offerLabel || 'agreed'}`)}:</span>
                              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                {formatVND(item.offerAmountVnd, locale)}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Footer Actions */}
                        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-strokedark">
                          <span className="text-[11px] text-slate-400">
                            {item.createdAt ? new Date(item.createdAt).toLocaleDateString(locale) : ''}
                          </span>

                          <div className="flex items-center gap-2">
                            {item.rawBuyback && (
                              <button
                                type="button"
                                onClick={() => setPreviewItem(item)}
                                className="rounded-md bg-slate-100 px-2.5 py-1 text-[13px] font-medium text-slate-700 hover:bg-slate-200 max-[640px]:min-h-11 max-[640px]:px-3 dark:bg-meta-4 dark:text-slate-200"
                              >
                                {t('quickView')}
                              </button>
                            )}
                            <Link
                              href={detailRoute}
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

                {/* Hub Pagination */}
                {totalHubPages > 1 && (
                  <div className="mt-6 flex items-center justify-between max-[640px]:gap-3 max-[640px]:[&>button]:flex-1 border-t border-slate-100 pt-4 text-xs dark:border-strokedark">
                    <button
                      type="button"
                      onClick={() => setHubPage((p) => Math.max(1, p - 1))}
                      disabled={hubPage === 1}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 max-[640px]:min-h-11 disabled:opacity-30 disabled:pointer-events-none dark:border-strokedark dark:bg-boxdark dark:text-slate-300 dark:hover:bg-meta-4"
                    >
                      ← {t('prev')}
                    </button>
                    <div className="flex items-center gap-1.5 max-[640px]:hidden">
                      {Array.from({ length: totalHubPages }, (_, i) => i + 1).map((page) => (
                        <button
                          key={page}
                          type="button"
                          onClick={() => setHubPage(page)}
                          className={`min-w-[32px] rounded-lg px-2.5 py-1 font-bold transition-all max-[640px]:min-h-11 max-[640px]:min-w-11 ${
                            hubPage === page
                              ? 'bg-slate-800 text-white shadow-2xs'
                              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-strokedark dark:bg-boxdark dark:text-slate-300 dark:hover:bg-meta-4'
                          }`}
                        >
                          {page}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setHubPage((p) => Math.min(totalHubPages, p + 1))}
                      disabled={hubPage === totalHubPages}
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

      {/* Quick Modal Preview */}
      {previewItem?.rawBuyback && (
        <Modal
          open={Boolean(previewItem)}
          onClose={() => setPreviewItem(null)}
          title={t('modalTitle', { code: `TM${previewItem.id}`, name: previewItem.assetName || t('assetFallback') })}
          size="lg"
        >
          <div className="space-y-5 p-1 max-h-[75vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                TM{previewItem.id}
              </span>
              <ServiceStatusBadge
                status={previewItem.status}
                label={buybackStatus(previewItem)}
                size="md"
              />
            </div>

            {/* Visual Process Timeline */}
            <ServiceTimeline
              status={previewItem.status}
              events={previewItem.rawBuyback.events}
              mode={previewItem.serviceType as any}
            />

            {/* Customer Evidence */}
            <ServiceMediaGallery
              files={previewItem.rawBuyback.evidence || []}
              title={t('customerMedia.title')}
              subtitle={t('customerMedia.subtitle')}
              badge={t('customerMedia.badge')}
            />

            {/* Shop Inspection Evidence */}
            {previewItem.rawBuyback.inspectionEvidence && previewItem.rawBuyback.inspectionEvidence.length > 0 && (
              <ServiceMediaGallery
                files={previewItem.rawBuyback.inspectionEvidence}
                title={t('shopMedia.title')}
                subtitle={t('shopMedia.subtitle')}
                badge={t('shopMedia.badge')}
              />
            )}

            {/* CTA */}
            <div className="flex justify-end pt-3 border-t border-slate-100">
              <Link
                href={`/services/${previewItem.serviceType}?yeucau=${previewItem.id}`}
                className="mu-button"
              >
                {t('openFull')} →
              </Link>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}

