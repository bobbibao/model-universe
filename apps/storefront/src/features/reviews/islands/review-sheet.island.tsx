'use client';

import { REVIEW_POINTS, REVIEW_WITH_MEDIA_POINTS } from '@mu/domain';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { ProductImage } from '@/components/product-image';
import { lockPageScroll } from '@/lib/scroll-lock';
import { reviewDay } from '../review-day';
import { type IReviewDraft, ReviewFormIsland } from './review-form.island';

export interface IReviewedProduct {
  readonly productId: number;
  readonly productName: string;
  readonly imageUrl: string;
  /** Unknown where only the product was named. */
  readonly orderId?: number;
  readonly deliveredAt?: string | null;
}

const LINE = { viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: '1.6' } as const;

const Thumb = ({ src, name }: { readonly src: string; readonly name: string }) => (
  <span className="review-sheet-thumb">
    <ProductImage src={src} alt={name} sizes="56px" className="object-contain" />
  </span>
);

interface IWaitingProps {
  readonly items: readonly IReviewedProduct[];
  readonly onPick: (productId: number) => void;
}

const Waiting = ({ items, onPick }: IWaitingProps) => {
  const t = useTranslations('reviewRewards');
  const locale = useLocale();
  return (
    <div className="review-sheet-body">
      <h2 id="review-sheet-title">{t('sheetTitle')}</h2>
      <p className="review-sheet-note">{t('sheetNote', { plain: REVIEW_POINTS, media: REVIEW_WITH_MEDIA_POINTS })}</p>
      {items.length === 0 ? (
        <p className="review-sheet-done">{t('done')}</p>
      ) : (
        <ul className="review-sheet-list">
          {items.map(({ productId, productName, imageUrl, deliveredAt }) => (
            <li key={productId}>
              <Thumb src={imageUrl} name={productName} />
              <span className="review-sheet-name">
                <strong>{productName}</strong>
                {deliveredAt ? <small>{t('deliveredOn', { date: reviewDay(deliveredAt, locale) })}</small> : null}
              </span>
              <button
                type="button"
                className="review-sheet-pick"
                onClick={() => {
                  onPick(productId);
                }}
              >
                {t('review')}
                <span className="points-chip">
                  +{REVIEW_POINTS}–{REVIEW_WITH_MEDIA_POINTS}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export interface IReviewSheetIslandProps {
  readonly items: readonly IReviewedProduct[];
  /** Opens straight on the form of this one. */
  readonly initialProductId?: number | undefined;
  readonly draft?: IReviewDraft | undefined;
  readonly onReviewed: (productId: number) => void;
  readonly onClose: () => void;
}

/** The received products that wait for a review, each worth points; picking one opens its form in place. */
export const ReviewSheetIsland = ({ items, initialProductId, draft, onReviewed, onClose }: IReviewSheetIslandProps) => {
  const t = useTranslations('reviewRewards');
  const [activeId, setActiveId] = useState(initialProductId);
  const close = useRef(onClose);
  const active = items.find(({ productId }) => productId === activeId);

  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close.current();
    };
    globalThis.addEventListener('keydown', onKeyDown);
    const unlock = lockPageScroll();
    return () => {
      globalThis.removeEventListener('keydown', onKeyDown);
      unlock();
    };
  }, []);

  return (
    <div
      className="review-sheet-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="review-sheet" role="dialog" aria-modal="true" aria-labelledby="review-sheet-title">
        <header className="review-sheet-head">
          {active && items.length > 1 ? (
            <button
              type="button"
              className="review-sheet-back"
              onClick={() => {
                setActiveId(undefined);
              }}
            >
              <svg {...LINE} strokeLinecap="round">
                <path d="M12 4l-6 6 6 6" />
              </svg>
              {t('back')}
            </button>
          ) : (
            <span />
          )}
          <button type="button" className="review-sheet-close" onClick={onClose} aria-label={t('close')}>
            <svg {...LINE} strokeLinecap="round">
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>
        </header>
        {active ? (
          <div className="review-sheet-body" key="form">
            <div className="review-sheet-product">
              <Thumb src={active.imageUrl} name={active.productName} />
              <span>
                <strong id="review-sheet-title">{active.productName}</strong>
                {active.orderId === undefined ? null : (
                  <small>{t('orderCode', { code: `MU${String(active.orderId)}` })}</small>
                )}
              </span>
            </div>
            <ReviewFormIsland
              variant="sheet"
              productId={active.productId}
              draft={draft}
              onPosted={() => {
                onReviewed(active.productId);
                setActiveId(undefined);
              }}
            />
          </div>
        ) : (
          <Waiting key="list" items={items} onPick={setActiveId} />
        )}
      </div>
    </div>
  );
};

export interface IReviewDialogIslandProps {
  /** The sheet is open as long as there is a product to review. */
  readonly product: IReviewedProduct | undefined;
  readonly draft?: IReviewDraft | undefined;
  readonly onClose: () => void;
  readonly onPosted: () => void;
}

/** The sheet for one product. The page needs the texts `refusals`, `reviewForm` and `reviewRewards`. */
export const ReviewDialogIsland = ({ product, draft, onClose, onPosted }: IReviewDialogIslandProps) =>
  product ? (
    <ReviewSheetIsland
      items={[product]}
      initialProductId={product.productId}
      draft={draft}
      onClose={onClose}
      onReviewed={() => {
        onClose();
        onPosted();
      }}
    />
  ) : null;
