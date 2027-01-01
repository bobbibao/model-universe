import { useTranslations } from 'next-intl';
import { IncludedGifts } from '@/components/product/included-gifts';
import type { IBagItem } from '@/features/bag/utils/bag';
import { useBag } from '@/features/bag/hooks/use-bag';
import type { CartQuote } from '../utils/checkout';
import { CartLineItem } from './cart-line-item';

export interface ICartLinesProps {
  readonly items: readonly IBagItem[];
  readonly quote: CartQuote | undefined;
  readonly isMemberPriced: boolean;
  readonly isLoading?: boolean;
  readonly hasError?: boolean;
  readonly onRetry?: () => void;
}

/** The goods, and what to do about those that are gone. */
export const CartLines = ({
  items,
  quote,
  isMemberPriced,
  isLoading = false,
  hasError = false,
  onRetry,
}: ICartLinesProps) => {
  const t = useTranslations('checkout');
  const tCommon = useTranslations('common');
  const { setQuantity } = useBag();
  const lines = quote?.lines ?? [];
  const gone = lines.filter(({ status }) => status === 'UNAVAILABLE' || status === 'OUT_OF_STOCK');
  return (
    <section className="cart-items-panel" aria-label={t('itemsTitle')}>
      <div className="cart-panel-heading">
        <h2>{t('itemsTitle')}</h2>
        <span>{items.length}</span>
      </div>
      {hasError && (
        <div className="cart-issues" role="alert">
          <span>{tCommon('error')}</span>
          {onRetry && (
            <button type="button" onClick={onRetry}>
              {tCommon('retry')}
            </button>
          )}
        </div>
      )}
      {!hasError && !quote && isLoading && (
        <p className="mu-note py-6" role="status">
          {t('quotePending')}
        </p>
      )}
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
      {!hasError && <IncludedGifts gifts={quote?.gifts ?? []} />}
    </section>
  );
};
