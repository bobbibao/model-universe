'use client';

import { Button, EmptyState, Icon, Image, Pagination, Skeleton, StatusBadge } from '@mu/ui';
import { useToast } from '@/components/toast';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { AccountGateIsland } from '@/features/account/islands/account-gate.island';
import { useShownProblem } from '@/features/account/use-account-problem';
import { useRequest } from '@/features/requests/use-request';
import { Notice } from '@/features/session/components/notice';
import { Link, useRouter } from '@/i18n/navigation';
import { idParam } from '@/lib/search-params';
import { useRequestKey } from '@/lib/use-request-key';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { type ListingContent, type ListingList, STATUS_LOOK } from '../listing';
import { canSell, type Partner } from '../partner';
import { AllListingsLink, ListingDetailIsland } from './listing-detail.island';
import { ListingFormIsland } from './listing-form.island';

/** The server answers with this many listings at a time. */
const PER_PAGE = 30;
/** `?tin=` with a number opens a listing, with this word the form for a new one. */
const NEW = 'moi';

const askPartner = async (): Promise<Partner | null> =>
  (await answerOf(visitorApi().GET('/api/v1/partners/application'))).partner;

interface ILoadingProps {
  readonly problem: string | undefined;
  readonly onRetry: () => void;
}

const Loading = ({ problem, onRetry }: ILoadingProps) => {
  const t = useTranslations('partnerListings');
  if (problem === undefined)
    return (
      <div role="status">
        <span className="sr-only">{t('loading')}</span>
        <Skeleton className="h-64 rounded-panel" />
      </div>
    );
  return (
    <Notice tone="danger">
      <p>{problem}</p>
      <Button type="button" variant="secondary" className="mt-3" onClick={onRetry}>
        {t('retry')}
      </Button>
    </Notice>
  );
};

/** A seller who cannot sell right now still sees what they have. */
const VerificationNote = () => {
  const t = useTranslations('partnerListings');
  return (
    <Notice tone="success">
      <p>{t('verificationRequired')}</p>
      <Link href="/services/partner" className="mt-1 inline-flex min-h-11 items-center font-semibold underline">
        {t('verification')}
      </Link>
    </Notice>
  );
};

const NewListing = ({ partner }: { readonly partner: Partner }) => {
  const t = useTranslations('partnerListings');
  const router = useRouter();
  const { notify } = useToast();
  const withKey = useRequestKey();

  const create = async (body: ListingContent): Promise<void> => {
    const { id } = await withKey(body, (requestKey) => {
      const params = { header: { 'idempotency-key': requestKey } };
      return answerOf(visitorApi().POST('/api/v1/partners/listings', { params, body }));
    });
    notify({ tone: 'success', title: t('draftSaved') });
    router.replace(`/partner/inventory?tin=${String(id)}`);
  };

  return (
    <div className="space-y-6">
      <AllListingsLink />
      <ListingFormIsland
        listing={null}
        maxValueVnd={partner.maxListingValueVnd}
        onSend={create}
        onCancel={() => {
          router.push('/partner/inventory');
        }}
      />
    </div>
  );
};

const Limits = ({ partner, list: { rows, count } }: { readonly partner: Partner; readonly list: ListingList }) => {
  const t = useTranslations('partnerListings');
  const { money } = useShopFormat();
  const { maxListings, maxListingValueVnd } = partner;
  if (maxListings === null) return null;
  const value = money(maxListingValueVnd ?? 0);
  // Only with every listing on this page can the page count the ones in use.
  const used = count <= rows.length ? rows.filter(({ status }) => status !== 'hidden').length : null;
  return (
    <p className="text-sm leading-6 text-muted">
      {used === null
        ? t('limits', { count: maxListings, value })
        : t('limitsUsed', { used, count: maxListings, value })}
    </p>
  );
};

const Inventory = ({ partner }: { readonly partner: Partner }) => {
  const t = useTranslations('partnerListings');
  const { money } = useShopFormat();
  const [page, setPage] = useState(1);
  const [list, setList] = useState<ListingList>();
  const [error, setError] = useState<unknown>();
  const problem = useShownProblem(error);

  const load = useCallback(async (): Promise<void> => {
    setError(undefined);
    try {
      const params = { query: { offset: (page - 1) * PER_PAGE } };
      setList(await answerOf(visitorApi().GET('/api/v1/partners/listings', { params })));
    } catch (failure) {
      setError(failure);
    }
  }, [page]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!list || problem !== undefined) return <Loading problem={problem} onRetry={() => void load()} />;
  const { rows, count } = list;
  const action: ReactNode = canSell(partner) ? (
    <Button asChild>
      <Link href={`/partner/inventory?tin=${NEW}`}>{t('create')}</Link>
    </Button>
  ) : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-title-sm font-semibold text-navy-950">{t('queueCount', { count })}</h2>
        {count > 0 ? action : null}
      </div>
      <Limits partner={partner} list={list} />
      {count === 0 ? <EmptyState iconName="box" title={t('emptyQueue')} action={action} /> : null}
      <ul className="space-y-3">
        {rows.map(({ id, name, imageUrl, priceVnd, stock, status }) => (
          <li key={id}>
            <Link
              href={`/partner/inventory?tin=${String(id)}`}
              className="flex items-center gap-4 rounded-panel border border-ivory-line bg-surface p-4 shadow-mu-sm hover:border-brand"
            >
              <span className="relative size-16 shrink-0 overflow-hidden rounded-card bg-paper">
                <Image src={imageUrl} alt="" fit="contain" isFill sizes="64px" className="p-1" />
              </span>
              <span className="min-w-0 grow">
                <span className="flex flex-wrap items-center gap-2 text-sm text-muted">
                  #{id}
                  <StatusBadge status={STATUS_LOOK[status]} label={t(`statuses.${status}`)} />
                </span>
                <span className="mt-1 block font-semibold wrap-anywhere text-navy-950">{name}</span>
                <span className="block text-sm text-ink-muted">
                  {money(priceVnd)} · {t('quantity', { count: stock })}
                </span>
              </span>
              <Icon name="chevron-right" size={18} className="shrink-0 text-muted" />
            </Link>
          </li>
        ))}
      </ul>
      {count > PER_PAGE ? (
        <Pagination
          page={page}
          totalPages={Math.ceil(count / PER_PAGE)}
          onPageChange={setPage}
          labels={{
            navigationLabel: t('pages'),
            previousLabel: t('previousPage'),
            nextLabel: t('nextPage'),
            pageLabel: (number) => t('page', { page: number }),
          }}
        />
      ) : null}
    </div>
  );
};

const Workspace = () => {
  const chosen = useSearchParams().get('tin') ?? undefined;
  const { request: partner, error, reload } = useRequest(askPartner);
  const problem = useShownProblem(error);

  if (partner === undefined) return <Loading problem={problem} onRetry={() => void reload()} />;
  if (!partner) return <VerificationNote />;
  const listingId = idParam(chosen);
  return (
    <div className="space-y-6">
      {canSell(partner) ? null : <VerificationNote />}
      {listingId === null ? null : <ListingDetailIsland key={listingId} partner={partner} listingId={listingId} />}
      {listingId === null && chosen === NEW && canSell(partner) ? <NewListing partner={partner} /> : null}
      {listingId === null && (chosen !== NEW || !canSell(partner)) ? <Inventory partner={partner} /> : null}
    </div>
  );
};

/** What a partner has for sale. The shop reads every listing before anybody else sees it. */
export const PartnerInventoryIsland = () => {
  const t = useTranslations('partnerListings');
  return (
    <AccountGateIsland guestIntro={t('guest')}>
      <Workspace />
    </AccountGateIsland>
  );
};
