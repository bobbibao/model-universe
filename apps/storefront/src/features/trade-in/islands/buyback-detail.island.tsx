'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { ServiceStatusBadge } from '@/features/services/components/service-status-badge';
import { ServiceTimeline } from '@/features/services/components/service-timeline';
import { MediaGalleryIsland } from '@/features/services/islands/media-gallery.island';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import { useShownTime } from '@/lib/use-shown-time';
import { BuybackCondition } from '../components/buyback-condition';
import { BuybackOffers } from '../components/buyback-offers';
import { ConditionCase } from '../components/condition-case';
import { ASSET_FACTS, type Buyback, isTrade } from '../trade-in';
import { useBuybackStatusText } from '../use-buyback-status-text';
import { type BuybackStep, BuybackStepsIsland } from './buyback-steps.island';

const Folded = ({ title, children }: { readonly title: ReactNode; readonly children: ReactNode }) => (
  <details className="group rounded-xl border border-slate-200/90 dark:border-strokedark">
    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-slate-900 dark:text-white [&::-webkit-details-marker]:hidden">
      {title}
      <svg
        viewBox="0 0 12 12"
        width="12"
        height="12"
        aria-hidden="true"
        className="shrink-0 text-slate-400 transition-transform group-open:rotate-180"
      >
        <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </summary>
    {children}
  </details>
);

const Head = ({ request }: { readonly request: Buyback }) => {
  const t = useTranslations('buyback');
  const { money } = useShopFormat();
  const { dateTime } = useShownTime();
  const statusText = useBuybackStatusText();
  const { asset, code, createdAt, finalOffer, inboundReference, preliminaryOffer, status } = request;
  const offer = finalOffer ?? preliminaryOffer;
  const tracking = inboundReference ? t('list.tracking', { ref: inboundReference }) : null;

  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">{code}</span>
          <span aria-hidden>·</span>
          <span>{t(isTrade(request) ? 'list.kindTrade' : 'list.kindBuyback')}</span>
          <span aria-hidden>·</span>
          <span>{dateTime(createdAt)}</span>
          <ServiceStatusBadge status={status} label={statusText(request)} size="sm" />
        </div>
        <h2 className="mt-1.5 text-lg font-semibold text-slate-900 dark:text-white">{asset.name}</h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          {[asset.modelCode, asset.version, tracking].filter(Boolean).join(' · ')}
        </p>
      </div>
      {offer && (
        <div className="text-right">
          <span className="block text-xs text-slate-500 dark:text-slate-400">
            {t(finalOffer ? 'list.finalPrice' : 'list.firstPrice')}
          </span>
          <span className="font-mono text-xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
            {money(offer.amountVnd)}
          </span>
        </div>
      )}
    </header>
  );
};

const Media = ({ request: { evidence, inspectionEvidence } }: { readonly request: Buyback }) => {
  const t = useTranslations('buyback');
  return (
    <Folded
      title={
        <>
          <span>{t('media')}</span>
          <span className="ml-auto text-xs font-normal text-slate-500">
            {t('list.files', { count: evidence.length + inspectionEvidence.length })}
          </span>
        </>
      }
    >
      <div className="space-y-4 border-t border-slate-100 p-4 dark:border-strokedark">
        <MediaGalleryIsland
          files={evidence}
          title={t('list.customerMedia')}
          subtitle={t('list.customerMediaSub')}
          badge={t('list.customerMediaBadge')}
          emptyMessage={t('list.customerMediaEmpty')}
        />
        {inspectionEvidence.length > 0 ? (
          <MediaGalleryIsland
            files={inspectionEvidence}
            title={t('list.shopMedia')}
            subtitle={t('list.shopMediaSub')}
            badge={t('list.shopMediaBadge')}
            emptyMessage={t('list.shopMediaEmpty')}
          />
        ) : (
          <p className="text-xs text-slate-500">{t('list.shopMediaLater')}</p>
        )}
      </div>
    </Folded>
  );
};

const Declared = ({ asset }: Pick<Buyback, 'asset'>) => {
  const t = useTranslations('buyback');
  const tCatalog = useTranslations('catalog');
  return (
    <Folded title={<span>{t('customerDeclared')}</span>}>
      <dl className="grid gap-x-6 gap-y-2 border-t border-slate-100 p-4 text-sm sm:grid-cols-2 dark:border-strokedark">
        {ASSET_FACTS.map((key) => (
          <div key={key} className="flex items-start justify-between gap-3">
            <dt className="max-w-[55%] text-slate-500 dark:text-slate-400">{t(`asset.${key}`)}</dt>
            <dd className="min-w-0 break-words text-right text-slate-800 dark:text-slate-200">
              {key === 'assemblyState' ? tCatalog(asset[key]) : asset[key] || '—'}
            </dd>
          </div>
        ))}
      </dl>
    </Folded>
  );
};

export interface IBuybackDetailIslandProps {
  readonly request: Buyback;
  readonly isBusy: boolean;
  readonly take: (body: BuybackStep) => void;
}

/** One unit on its way to the shop, and every step the customer can take. */
export const BuybackDetailIsland = ({ request, isBusy, take }: IBuybackDetailIslandProps) => {
  const t = useTranslations('buyback');
  const { id, version, status, events, productId } = request;
  return (
    <div
      id="buyback-detail"
      className="order-first min-w-0 scroll-mt-24 space-y-5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6 lg:order-none dark:border-strokedark dark:bg-boxdark"
    >
      <Head request={request} />
      <ServiceTimeline status={status} events={events} />
      <BuybackStepsIsland key={`steps-${String(id)}-${String(version)}`} {...{ request, isBusy, take }} />
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t('pricing')}</h3>
        <BuybackCondition key={`${String(id)}-${String(version)}`} request={request} />
        <ConditionCase
          key={id}
          purpose="buyback"
          request={request}
          isBusy={isBusy}
          onSend={(evidenceIds) => {
            take({ action: 'add_evidence', expectedVersion: version, evidenceIds });
          }}
        />
      </section>
      <BuybackOffers request={request} />
      <Media request={request} />
      <Declared asset={request.asset} />
      {productId === null ? null : (
        <Link className="mu-button-secondary inline-flex" href={`/shop/product/${String(productId)}`}>
          {t('listedModel')}
        </Link>
      )}
    </div>
  );
};
