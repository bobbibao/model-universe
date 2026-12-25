'use client';

import { useTranslations } from 'next-intl';
import { ProductImage } from '@/components/product-image';
import { useShopFormat } from '@/lib/use-shop-format';
import { type ListingList, PER_PAGE } from '../utils/listing';

export interface IListingQueueProps {
  /** `null` until the first page is here. */
  readonly list: ListingList | null;
  readonly offset: number;
  readonly selectedId: number | undefined;
  readonly isBusy: boolean;
  readonly onOpen: (id: number) => void;
  readonly onOffset: (offset: number) => void;
}

/** The listings of a seller, a page at a time. */
export const ListingQueue = ({ list, offset, selectedId, isBusy, onOpen, onOffset }: IListingQueueProps) => {
  const t = useTranslations('partnerListings');
  const tCommon = useTranslations('common');
  const { money } = useShopFormat();
  const { rows, count } = list ?? { rows: [], count: 0 };
  return (
    <aside className="partner-inventory-queue" aria-label={t('inventory')}>
      <div className="partner-queue-heading">
        <h2>{t('inventory')}</h2>
        <span>{t('queueCount', { count })}</span>
      </div>
      <div className="partner-queue-items">
        {list && rows.length === 0 ? <p className="partner-queue-empty">{t('emptyQueue')}</p> : null}
        {rows.map(({ id, name, imageUrl, status, priceVnd, stock }) => (
          <button
            key={id}
            type="button"
            className={`partner-listing-row ${selectedId === id ? 'is-selected' : ''}`}
            aria-pressed={selectedId === id}
            disabled={isBusy}
            onClick={() => {
              onOpen(id);
            }}
          >
            <span className="partner-listing-thumbnail">
              <ProductImage src={imageUrl} alt={name} className="object-contain" sizes="64px" />
            </span>
            <span className="partner-listing-copy">
              <span className="partner-listing-meta">
                <span>#{id} ·</span>
                <span className={`partner-status partner-status-${status}`}>{t(`statuses.${status}`)}</span>
              </span>
              <strong>{name}</strong>
              <span className="partner-listing-price">
                {money(priceVnd)} <span>· {t('quantity', { count: stock })}</span>
              </span>
            </span>
          </button>
        ))}
      </div>
      <div className="partner-queue-pagination">
        <button
          type="button"
          className="mu-button-secondary"
          disabled={offset === 0 || isBusy}
          onClick={() => {
            onOffset(Math.max(0, offset - PER_PAGE));
          }}
        >
          {tCommon('previous')}
        </button>
        <button
          type="button"
          className="mu-button-secondary"
          disabled={offset + PER_PAGE >= count || isBusy}
          onClick={() => {
            onOffset(offset + PER_PAGE);
          }}
        >
          {tCommon('next')}
        </button>
      </div>
    </aside>
  );
};
