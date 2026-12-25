'use client';

import { useTranslations } from 'next-intl';
import type { IBagItem } from '@/features/bag/utils/bag';
import { useBag } from '@/features/bag/hooks/use-bag';
import type { CartQuote } from '../utils/checkout';
import { CartLineItem } from './cart-line-item';

export interface ICartLinesProps {
  readonly items: readonly IBagItem[];
  readonly quote: CartQuote | undefined;
  readonly isMemberPriced: boolean;
}

/** The goods, and what to do about those that are gone. */
export const CartLines = ({ items, quote, isMemberPriced }: ICartLinesProps) => {
  const t = useTranslations('checkout');
  const { setQuantity } = useBag();
  const lines = quote?.lines ?? [];
  const gone = lines.filter(({ status }) => status === 'UNAVAILABLE' || status === 'OUT_OF_STOCK');
  return (
    <section className="cart-items-panel" aria-label={t('itemsTitle')}>
      <div className="cart-panel-heading">
        <h2>{t('itemsTitle')}</h2>
        <span>{items.length}</span>
      </div>
      {quote?.hasIssues && (
        <div className="cart-issues" role="alert">
          <span>{t('issues')}</span>
          {gone.length > 0 && (
            <button
              type="button"
              onClick={() => {
                for (const { productId } of gone) setQuantity(productId, 0);
              }}
            >
              {t('removeUnavailable')}
            </button>
          )}
        </div>
      )}
      {items.map((item) => (
        <CartLineItem
          key={item.productId}
          item={item}
          line={lines.find(({ productId }) => productId === item.productId)}
          isMemberPriced={isMemberPriced}
        />
      ))}
    </section>
  );
};
