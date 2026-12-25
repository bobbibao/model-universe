'use client';

import { Button, EmptyState, Icon, Image, Skeleton, StatusBadge, Timeline } from '@mu/ui';
import { useToast } from '@/components/toast';
import { useTranslations } from 'next-intl';
import { useCallback, useState } from 'react';
import { useShownProblem } from '@/features/account/use-account-problem';
import { SectionCard } from '@/features/checkout/components/section-card';
import { ConfirmActionIsland } from '@/features/requests/islands/confirm-action.island';
import { useRequest } from '@/features/requests/use-request';
import { Notice } from '@/features/session/components/notice';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import { ApiProblem, answerOf, visitorApi } from '@/lib/visitor-api';
import {
  canEdit,
  canSubmit,
  canWithdraw,
  type Guarantees,
  type GuaranteeStep,
  isOpenGuarantee,
  type Listing,
  type ListingStep,
  shopNoteOf,
  STATUS_LOOK,
} from '../listing';
import { canSell, type Partner } from '../partner';
import { ListingFormIsland } from './listing-form.island';
import { ListingGuaranteeIsland } from './listing-guarantee.island';

export const AllListingsLink = () => {
  const t = useTranslations('partnerListings');
  return (
    <Button asChild variant="secondary">
      <Link href="/partner/inventory">
        <Icon name="chevron-left" size={16} />
        {t('allListings')}
      </Link>
    </Button>
  );
};

const FACTS = ['brandName', 'modelCode', 'scale', 'boxCondition'] as const;
const DECLARED = ['includedAccessories', 'defects'] as const;

const ListingFacts = ({ listing }: { readonly listing: Listing }) => {
  const t = useTranslations('partnerListings');
  const { money } = useShopFormat();
  const { sku, status, priceVnd, stock, dispatchDays, condition, assemblyState, photos } = listing;
  const note = shopNoteOf(listing);

  return (
    <SectionCard
      title={listing.name}
      action={<StatusBadge status={STATUS_LOOK[status]} label={t(`statuses.${status}`)} />}
    >
      <div className="space-y-5 text-sm leading-6 text-ink">
        <p className="wrap-anywhere text-muted">
          #{listing.id} · {sku}
        </p>
        <p className="text-base">
          <strong>{money(priceVnd)}</strong> · {t('quantity', { count: stock })} ·{' '}
          {t('dispatch', { days: dispatchDays })}
        </p>
        {note === null ? null : (
          <Notice tone="danger">
            <p className="font-semibold">{t(status === 'hidden' ? 'shopHideNote' : 'shopNote')}</p>
            <p className="wrap-anywhere">{note}</p>
          </Notice>
        )}
        <p className="wrap-anywhere whitespace-pre-line">{listing.description}</p>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          {FACTS.map((key) => (
            <div key={key} className="min-w-0">
              <dt className="text-muted">{t(`fields.${key}`)}</dt>
              <dd className="wrap-anywhere">{listing[key] ?? '–'}</dd>
            </div>
          ))}
          <div>
            <dt className="text-muted">{t('fields.condition')}</dt>
            <dd>{t(`conditions.${condition}`)}</dd>
          </div>
          <div>
            <dt className="text-muted">{t('fields.assemblyState')}</dt>
            <dd>{t(`states.${assemblyState}`)}</dd>
          </div>
          {DECLARED.map((key) => (
            <div key={key} className="min-w-0">
              <dt className="text-muted">{t(`declared.${key}`)}</dt>
              <dd className="wrap-anywhere whitespace-pre-line">{listing[key].join('\n') || t('noneDeclared')}</dd>
            </div>
          ))}
        </dl>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {photos.map(({ id, url, originalName }) => (
            <li key={id}>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="relative block aspect-square overflow-hidden rounded-card border border-ivory-line bg-paper"
              >
                <Image src={url} alt={originalName} fit="contain" isFill sizes="200px" className="p-1" />
              </a>
            </li>
          ))}
        </ul>
        <p className="text-muted">{t('reviewGate')}</p>
      </div>
    </SectionCard>
  );
};

/** A listing and its guarantee belong together: the goods cannot change while the shop keeps money for them. */
interface IDossier {
  readonly listing: Listing;
  readonly guarantees: Guarantees;
}

const askDossier = async (listingId: number): Promise<IDossier> => {
  const params = { path: { listingId } };
  const [listing, guarantees] = await Promise.all([
    answerOf(visitorApi().GET('/api/v1/partners/listings/{listingId}', { params })),
    answerOf(visitorApi().GET('/api/v1/partners/listings/{listingId}/guarantee', { params })),
  ]);
  return { listing, guarantees };
};

export interface IListingDetailIslandProps {
  readonly partner: Partner;
  readonly listingId: number;
}

export const ListingDetailIsland = ({ partner, listingId }: IListingDetailIslandProps) => {
  const t = useTranslations('partnerListings');
  const tGuarantee = useTranslations('partnerGuarantee');
  const { time } = useShopFormat();
  const { notify } = useToast();
  const ask = useCallback(() => askDossier(listingId), [listingId]);
  const { request: dossier, error, reload, step } = useRequest(ask);
  const problem = useShownProblem(error);
  const [isEditing, setIsEditing] = useState(false);

  if (!dossier) {
    if (problem === undefined)
      return (
        <div role="status">
          <span className="sr-only">{t('loading')}</span>
          <Skeleton className="h-80 rounded-panel" />
        </div>
      );
    const isUnknown = error instanceof ApiProblem && error.isNotFound;
    return (
      <EmptyState
        iconName="alert"
        title={isUnknown ? t('unknown') : problem}
        action={
          isUnknown ? (
            <AllListingsLink />
          ) : (
            <Button type="button" onClick={() => void reload()}>
              {t('retry')}
            </Button>
          )
        }
      />
    );
  }

  const { listing, guarantees } = dossier;
  const { version: expectedVersion } = listing;
  const params = { path: { listingId } };

  // The answer of a step leaves out what it changed on the other side, so both are read again.
  const change = async (work: () => Promise<unknown>): Promise<void> => {
    await step(async () => {
      await work();
      return ask();
    });
  };
  const take = async (body: ListingStep, done: string): Promise<void> => {
    await change(() => answerOf(visitorApi().POST('/api/v1/partners/listings/{listingId}/actions', { params, body })));
    setIsEditing(false);
    notify({ tone: 'success', title: done });
  };
  const settle = async (body: GuaranteeStep, done: string): Promise<void> => {
    await change(() =>
      answerOf(visitorApi().POST('/api/v1/partners/listings/{listingId}/guarantee', { params, body })),
    );
    notify({ tone: 'success', title: done });
  };

  const isSeller = canSell(partner);
  const isHeld = guarantees.guarantees.some(isOpenGuarantee);
  const isEditable = isSeller && canEdit(listing) && !isHeld;

  return (
    <div className="space-y-6">
      <AllListingsLink />
      <ListingFacts listing={listing} />
      {isSeller && !isEditing ? (
        <div className="flex flex-wrap items-start gap-3">
          {canSubmit(listing) ? (
            <ConfirmActionIsland
              label={t('submitReview')}
              title={t('submitTitle')}
              description={t('submitNote')}
              onSend={() => take({ action: 'submit', expectedVersion }, t('submitted'))}
            />
          ) : null}
          {isEditable ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setIsEditing(true);
              }}
            >
              {t('edit')}
            </Button>
          ) : null}
          {canWithdraw(listing) ? (
            <ConfirmActionIsland
              label={t('withdraw')}
              title={t('withdrawTitle')}
              description={t('withdrawNote')}
              isDanger
              onSend={() => take({ action: 'hide', expectedVersion }, t('withdrawn'))}
            />
          ) : null}
        </div>
      ) : null}
      {isHeld && canEdit(listing) ? <p className="text-sm text-muted">{t('heldNote')}</p> : null}
      {isEditable && isEditing ? (
        <ListingFormIsland
          listing={listing}
          maxValueVnd={partner.maxListingValueVnd}
          onSend={(content, expectedStock) =>
            take({ ...content, action: 'edit', expectedVersion, expectedStock }, t('changesSaved'))
          }
          onCancel={() => {
            setIsEditing(false);
          }}
        />
      ) : null}
      <ListingGuaranteeIsland
        listing={listing}
        guarantees={guarantees}
        onAccept={({ policyVersion, requiredVnd }) =>
          settle(
            { action: 'accept', expectedVersion, policyVersion, requiredVnd, termsAccepted: true },
            tGuarantee('accepted'),
          )
        }
        onCancel={(guaranteeId) => settle({ action: 'cancel', guaranteeId }, tGuarantee('withdrawn'))}
      />
      <SectionCard title={t('history')}>
        <Timeline
          aria-label={t('history')}
          size="sm"
          items={listing.events
            .toSorted((a, b) => b.id - a.id)
            .map(({ id, action, createdAt }) => ({
              id: String(id),
              title: t.has(`events.${action}`) ? t(`events.${action}`) : t('events.other'),
              timestamp: time(createdAt),
              status: 'completed',
            }))}
        />
      </SectionCard>
    </div>
  );
};
