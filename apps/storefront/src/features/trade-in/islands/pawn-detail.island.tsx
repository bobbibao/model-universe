'use client';

import { useTranslations } from 'next-intl';
import type { IRefundRequest } from '@/features/requests/refund';
import { ServiceStatusBadge } from '@/features/services/components/service-status-badge';
import { MediaGalleryIsland } from '@/features/services/islands/media-gallery.island';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import { useShownTime } from '@/lib/use-shown-time';
import { ConditionCase } from '../components/condition-case';
import { PawnGovernance } from '../components/pawn-governance';
import { PawnHistory, PawnPayments } from '../components/pawn-history';
import { PawnRedemption } from '../components/pawn-redemption';
import { PawnTermsCard } from '../components/pawn-terms';
import { ASSET_FACTS, type Pawn } from '../trade-in';
import { type DisposalDecision, PawnDisposalIsland } from './pawn-disposal.island';
import { type PawnStep, PawnStepsIsland } from './pawn-steps.island';

interface IContractProps {
  readonly contract: Pawn;
}

const Head = ({ contract: { asset, id, status, terms } }: IContractProps) => {
  const t = useTranslations('pawn');
  const { money } = useShopFormat();
  return (
    <div className="border-b border-slate-100 pb-5 dark:border-strokedark">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-bold text-slate-700 bg-slate-100 dark:bg-meta-4 dark:text-slate-200 px-2.5 py-1 rounded-md">
            #{id}
          </span>
          <ServiceStatusBadge status={status} label={t(`status.${status}`)} size="md" />
        </div>
        {terms && (
          <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
            {t('limit')} {money(terms.principalVnd)}
          </span>
        )}
      </div>
      <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
        {asset.name}
      </h2>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{asset.version}</p>
    </div>
  );
};

const Asset = ({ contract: { asset, contractEvidenceIds, evidence } }: IContractProps) => {
  const t = useTranslations('pawn');
  const tBuyback = useTranslations('buyback');
  const tCatalog = useTranslations('catalog');
  const contractIds = new Set(contractEvidenceIds);
  return (
    <>
      <dl className="grid gap-3 sm:grid-cols-2">
        {ASSET_FACTS.map((key) => (
          <div key={key}>
            <dt className="mu-note">{tBuyback(`asset.${key}`)}</dt>
            <dd className="break-words whitespace-pre-line">
              {key === 'assemblyState' ? tCatalog(asset[key]) : asset[key]}
            </dd>
          </div>
        ))}
      </dl>
      <MediaGalleryIsland
        files={evidence.filter(({ id }) => !contractIds.has(id))}
        title={tBuyback('photos')}
        subtitle={t('assetPhotosSubtitle')}
        badge={t('assetPhotosBadge')}
        emptyMessage={t('noPhotos')}
      />
      {contractIds.size > 0 && (
        <MediaGalleryIsland
          files={evidence.filter(({ id }) => contractIds.has(id))}
          title={t('contractPhotos')}
          subtitle={t('contractPhotosSubtitle')}
          badge={t('signedContract')}
          emptyMessage={t('noPhotos')}
        />
      )}
    </>
  );
};

const WebQuote = ({ quote }: { readonly quote: NonNullable<Pawn['webQuote']> }) => {
  const t = useTranslations('pawn');
  const { money } = useShopFormat();
  return (
    <div className="rounded-lg border border-slate-200 p-4 text-sm">
      <h3 className="font-bold">{t('customerWebQuote')}</h3>
      {quote.amountVnd === null ? (
        <p className="mu-note">{t('webQuoteManual')}</p>
      ) : (
        <p className="mt-1 text-xl font-bold">{money(quote.amountVnd)}</p>
      )}
      <p className="mu-note">{t('webQuoteNote')}</p>
    </div>
  );
};

const PendingExtension = ({ extension }: { readonly extension: NonNullable<Pawn['extensionRequest']> }) => {
  const t = useTranslations('pawn');
  const { short } = useShownTime();
  return (
    <div>
      <h3 className="font-bold">{t('pendingExtension')}</h3>
      <p className="mu-note">
        {short(extension.proposedDueAt)} · {extension.reason}
      </p>
    </div>
  );
};

export interface IPawnDetailIslandProps extends IContractProps {
  readonly isBusy: boolean;
  readonly take: (step: PawnStep) => void;
  readonly onRefresh: () => void;
  readonly onEvidence: (evidenceIds: number[]) => void;
  readonly onRefund: (request: IRefundRequest, requestKey: string) => Promise<void>;
  readonly onDecide: (decision: DisposalDecision) => Promise<boolean>;
}

/** One contract: the loan, what is owed, and every step the customer can take. */
export const PawnDetailIsland = ({ contract, isBusy, take, ...on }: IPawnDetailIslandProps) => {
  const t = useTranslations('pawn');
  const tBuyback = useTranslations('buyback');
  const { id, version, contractReference, custodyReference, disposal, extensionRequest, productId, terms } = contract;
  return (
    <div
      id="pawn-detail"
      className="order-first min-w-0 scroll-mt-24 space-y-6 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-7 lg:order-none dark:border-strokedark dark:bg-boxdark"
    >
      <Head contract={contract} />
      <PawnGovernance
        key={`governance-${String(id)}`}
        contract={contract}
        isBusy={isBusy}
        onRefund={on.onRefund}
        onDispute={(details) => {
          take({ action: 'raise_dispute', expectedVersion: version, details });
        }}
      />
      <ConditionCase
        key={`condition-${String(id)}`}
        purpose="pawn"
        request={contract}
        isBusy={isBusy}
        onSend={on.onEvidence}
      />
      <Asset contract={contract} />
      {terms && <PawnTermsCard terms={terms} simulation={contract.simulation} />}
      {contractReference ? (
        <p className="mu-note">
          {t('contractReference')}: {contractReference}
        </p>
      ) : null}
      {custodyReference ? (
        <p className="mu-note">
          {t('customerCustodyReference')}: {custodyReference}
        </p>
      ) : null}
      {contract.disbursedAt === null ? null : (
        <PawnRedemption contract={contract} isBusy={isBusy} onRefresh={on.onRefresh} />
      )}
      <PawnStepsIsland key={`steps-${String(id)}-${String(version)}`} {...{ contract, isBusy, take }} />
      {extensionRequest && <PendingExtension extension={extensionRequest} />}
      {contract.webQuote && <WebQuote quote={contract.webQuote} />}
      {contract.status === 'disposed' && disposal && (
        <PawnDisposalIsland
          key={`disposal-${String(id)}-${String(version)}`}
          {...{ contract, disposal, isBusy }}
          onDecide={on.onDecide}
        />
      )}
      {productId === null ? null : (
        <Link className="mu-button" href={`/shop/product/${String(productId)}`}>
          {tBuyback('listedModel')}
        </Link>
      )}
      <PawnPayments payments={contract.payments} />
      <PawnHistory events={contract.events} />
    </div>
  );
};
