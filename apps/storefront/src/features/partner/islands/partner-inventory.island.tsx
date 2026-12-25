'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { type ReactNode, useEffect, useState } from 'react';
import { LineIcon } from '@/components/line-icon';
import { useSession } from '@/features/session/islands/session-provider.island';
import { Link } from '@/i18n/navigation';
import { idParam } from '@/lib/search-params';
import { useRequestKey } from '@/lib/use-request-key';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { ListingArticle, ListingHistory } from '../components/listing-article';
import { ListingQueue } from '../components/listing-queue';
import { canEdit, type ListingContent, type ListingList, type ListingStep } from '../listing';
import { canSell, type Partner } from '../partner';
import { useInventory } from '../use-inventory';
import { ListingFormIsland } from './listing-form.island';
import { ListingGuaranteeIsland } from './listing-guarantee.island';

const NARROW = '(max-width: 1023.98px)';

/** The limits the shop agreed with this seller, so a listing over them is caught before it is sent. */
const Limits = ({ partner, list }: { readonly partner: Partner; readonly list: ListingList }) => {
  const t = useTranslations('partnerListings');
  const { money } = useShopFormat();
  const { maxListings, maxListingValueVnd } = partner;
  const { rows, count } = list;
  if (maxListings === null) return null;
  const limits = { count: maxListings, value: money(maxListingValueVnd ?? 0) };
  // Only with every listing on this page can the page count the ones in use.
  const used = rows.filter(({ status }) => status !== 'hidden').length;
  return (
    <p className="mu-note mt-5" role="note">
      {count <= rows.length ? t('limitsUsed', { ...limits, used }) : t('limits', limits)}
    </p>
  );
};

const NothingOpen = () => {
  const t = useTranslations('partnerListings');
  return (
    <div className="partner-detail-empty">
      <span>
        <LineIcon name="box" size={30} />
      </span>
      <h2>{t('selectListing')}</h2>
      <p>{t('selectListingHint')}</p>
    </div>
  );
};

const Workspace = () => {
  const t = useTranslations('partnerListings');
  const tCommon = useTranslations('common');
  const withKey = useRequestKey();
  const linkedId = idParam(useSearchParams().get('tin') ?? undefined);
  const { inventory, selected, setSelected, isBusy, hasFailed, load, open, send, ...pages } = useInventory(linkedId);
  const [isCreating, setIsCreating] = useState(false);
  const [isLocked, setIsLocked] = useState(true);
  const selectedId = selected?.id;

  useEffect(() => {
    if (selectedId !== undefined && matchMedia(NARROW).matches)
      document.getElementById('seller-listing-detail')?.scrollIntoView({ block: 'start' });
  }, [selectedId]);

  const show = async (id: number): Promise<void> => {
    if (await open(id)) setIsCreating(false);
  };
  const save = async (content: ListingContent): Promise<void> => {
    if (selected) {
      const { id: listingId, version: expectedVersion, stock: expectedStock } = selected;
      const body = { ...content, action: 'edit', expectedVersion, expectedStock } as const;
      const params = { path: { listingId } };
      await send(
        () => answerOf(visitorApi().POST('/api/v1/partners/listings/{listingId}/actions', { params, body })),
        ({ status }) => t('changesSaved', { status: t(`statuses.${status}`) }),
      );
      return;
    }
    const isSaved = await send(
      () =>
        withKey(content, (requestKey) => {
          const params = { header: { 'idempotency-key': requestKey } };
          return answerOf(visitorApi().POST('/api/v1/partners/listings', { params, body: content }));
        }),
      () => t('draftSaved'),
    );
    if (isSaved) setIsCreating(false);
  };
  const act = (action: 'submit' | 'hide'): void => {
    if (!selected) return;
    const body: ListingStep = { action, expectedVersion: selected.version };
    const params = { path: { listingId: selected.id } };
    void send(
      () => answerOf(visitorApi().POST('/api/v1/partners/listings/{listingId}/actions', { params, body })),
      ({ status }) => t('actionSaved', { status: t(`statuses.${status}`) }),
    );
  };

  const partner = inventory?.partner ?? null;
  const isSeller = partner !== null && canSell(partner);
  const isEditable = isSeller && (isCreating || (!isLocked && selected !== null && canEdit(selected)));
  return (
    <>
      <div className="partner-inventory-actions">
        {isSeller && (
          <button
            type="button"
            className="mu-button"
            disabled={isBusy}
            onClick={() => {
              setIsCreating(true);
              setSelected(null);
            }}
          >
            {t('create')}
          </button>
        )}
        <button
          type="button"
          className="mu-button-secondary"
          disabled={isBusy}
          onClick={() => {
            void load();
            if (selectedId !== undefined) void show(selectedId);
          }}
        >
          <LineIcon name="refresh" size={16} /> {tCommon('refresh')}
        </button>
        <Link href="/services/partner" className="mu-button-secondary">
          {t('verification')}
        </Link>
      </div>
      {hasFailed && (
        <p className="mu-note" role="alert">
          {t('loadFailed')}
        </p>
      )}
      {!inventory && !hasFailed && (
        <p className="mu-note" role="status">
          {tCommon('loading')}
        </p>
      )}
      {inventory && !isSeller ? <p className="mu-note mt-5">{t('verificationRequired')}</p> : null}
      {inventory && isSeller ? <Limits partner={partner} list={inventory.list} /> : null}
      <div className="partner-inventory-layout">
        <ListingQueue
          list={inventory?.list ?? null}
          offset={pages.offset}
          selectedId={selectedId}
          isBusy={isBusy}
          onOpen={(id) => void show(id)}
          onOffset={pages.setOffset}
        />
        <div
          id="seller-listing-detail"
          className="partner-inventory-detail"
          aria-label={t('details')}
          aria-busy={isBusy}
        >
          {!selected && !isCreating && <NothingOpen />}
          {selected && (
            <>
              <ListingArticle listing={selected} isSeller={isSeller} isBusy={isBusy} onAct={act} />
              <ListingGuaranteeIsland
                key={`${String(selected.id)}-${String(selected.version)}`}
                listing={selected}
                onLock={setIsLocked}
              />
            </>
          )}
          {isEditable && (
            <ListingFormIsland
              key={isCreating ? 'new' : `${String(selectedId)}-${String(selected?.version)}`}
              listing={selected}
              categories={inventory?.categories ?? []}
              maxValueVnd={partner.maxListingValueVnd}
              isBusy={isBusy}
              onSend={(content) => void save(content)}
            />
          )}
          {selected && <ListingHistory events={selected.events} />}
        </div>
      </div>
    </>
  );
};

export interface IPartnerInventoryIslandProps {
  /** For who is not signed in. */
  readonly guest: ReactNode;
}

/** What a partner has for sale. The shop reads every listing before anybody else sees it. */
export const PartnerInventoryIsland = ({ guest }: IPartnerInventoryIslandProps) => {
  const { account } = useSession();
  return account ? <Workspace key={account.id} /> : guest;
};
