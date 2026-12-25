'use client';

import { useTranslations } from 'next-intl';
import { ProductImage } from '@/components/product-image';
import { useShopFormat } from '@/lib/use-shop-format';
import { useShownTime } from '@/lib/use-shown-time';
import { canSubmit, canWithdraw, type Listing, shopNoteOf } from '../utils/listing';

const FACTS = ['modelCode', 'scale', 'boxCondition'] as const;
const DECLARED = ['includedAccessories', 'defects'] as const;

interface IListingProps {
  readonly listing: Listing;
}

const ShopNote = ({ listing }: IListingProps) => {
  const t = useTranslations('partnerListings');
  const note = shopNoteOf(listing);
  return note === null ? null : (
    <div className="rounded border border-amber-400/60 bg-amber-50 p-3 text-amber-900" role="note">
      <p className="text-sm font-semibold">{t(listing.status === 'hidden' ? 'shopHideNote' : 'shopNote')}</p>
      <p className="mt-1 break-words">{note}</p>
    </div>
  );
};

const Facts = ({ listing }: IListingProps) => {
  const t = useTranslations('partnerListings');
  const textOf = (key: (typeof FACTS)[number]): string => {
    const text = listing[key] ?? '';
    return text === '' ? '—' : text;
  };
  return (
    <dl className="mt-4 grid gap-3 sm:grid-cols-2">
      {FACTS.map((key) => (
        <div key={key}>
          <dt className="text-sm font-semibold">{t(`fields.${key}`)}</dt>
          <dd className="mu-note break-words">{textOf(key)}</dd>
        </div>
      ))}
      <div>
        <dt className="text-sm font-semibold">{t('fields.condition')}</dt>
        <dd className="mu-note">{t(`conditions.${listing.condition}`)}</dd>
      </div>
      <div>
        <dt className="text-sm font-semibold">{t('fields.assemblyState')}</dt>
        <dd className="mu-note">{t(`states.${listing.assemblyState}`)}</dd>
      </div>
      {DECLARED.map((key) => (
        <div key={key}>
          <dt className="text-sm font-semibold">{t(`display.${key}`)}</dt>
          <dd className="mu-note whitespace-pre-wrap">{listing[key].join('\n') || t('noneDeclared')}</dd>
        </div>
      ))}
    </dl>
  );
};

export interface IListingArticleProps extends IListingProps {
  /** Whether this seller may sell right now. */
  readonly isSeller: boolean;
  readonly isBusy: boolean;
  readonly onAct: (action: 'submit' | 'hide') => void;
}

/** One listing as the shop reads it, with what the seller can do about it. */
export const ListingArticle = ({ listing, isSeller, isBusy, onAct }: IListingArticleProps) => {
  const t = useTranslations('partnerListings');
  const { money } = useShopFormat();
  const { id, status, name, sku, priceVnd, stock, dispatchDays, description, photos } = listing;
  return (
    <article className="mu-panel p-6">
      <p className="mu-eyebrow">
        #{id} · <span role="status">{t(`statuses.${status}`)}</span>
      </p>
      <h2 className="mu-heading mt-3 break-words text-2xl">{name}</h2>
      <p className="mu-note">{sku}</p>
      <p className="mu-note">
        {money(priceVnd)} · {t('quantity', { count: stock })} · {t('dispatch', { days: dispatchDays })}
      </p>
      <p className="mu-note whitespace-pre-wrap">{description}</p>
      <ShopNote listing={listing} />
      <p className="mu-note">{t('reviewGate')}</p>
      <Facts listing={listing} />
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {photos.map((photo) => (
          <a
            key={photo.id}
            href={photo.url}
            target="_blank"
            rel="noreferrer"
            className="relative block aspect-square overflow-hidden rounded-lg"
          >
            <ProductImage
              src={photo.url}
              alt={photo.originalName}
              className="object-contain"
              sizes="(max-width: 640px) 45vw, 220px"
            />
          </a>
        ))}
      </div>
      {isSeller && (
        <div className="mt-5 flex flex-wrap gap-3">
          {canSubmit(listing) && (
            <button
              type="button"
              className="mu-button"
              disabled={isBusy}
              onClick={() => {
                onAct('submit');
              }}
            >
              {t('submitReview')}
            </button>
          )}
          {canWithdraw(listing) && (
            <button
              type="button"
              className="mu-button-secondary"
              disabled={isBusy}
              onClick={() => {
                onAct('hide');
              }}
            >
              {t('withdraw')}
            </button>
          )}
        </div>
      )}
    </article>
  );
};

export const ListingHistory = ({ events }: Pick<Listing, 'events'>) => {
  const t = useTranslations('partnerListings');
  const { dateTime } = useShownTime();
  return (
    <article className="mu-panel p-6">
      <h2 className="mu-heading text-2xl">{t('history')}</h2>
      {events.map(({ id, action, createdAt, details: { reason } }) => (
        <div key={id} className="mt-5 border-l border-store-muted/30 pl-4">
          <strong>{t(t.has(`events.${action}`) ? `events.${action}` : 'events.edited')}</strong>
          <p className="mu-note">{dateTime(createdAt)}</p>
          {typeof reason === 'string' && <p className="mu-note">{reason}</p>}
        </div>
      ))}
    </article>
  );
};
