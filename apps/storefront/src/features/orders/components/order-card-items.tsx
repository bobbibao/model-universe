import { REVIEW_POINTS, REVIEW_WITH_MEDIA_POINTS } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { ProductImage } from '@/components/product/product-image';
import { Link } from '@/i18n/navigation';
import type { Order } from '../utils/order';
import type { ShownPrices } from '../utils/order-prices';
import { OrderLinePrice } from './order-line-price';

/** What the customer can still do about a product they received. */
export type ReviewChance = 'open' | 'written' | 'over';

interface IReviewProps {
  readonly chance: ReviewChance;
  readonly onReview: () => void;
}

const Review = ({ chance, onReview }: IReviewProps) => {
  const t = useTranslations('reviewRewards');
  if (chance === 'written') return <small className="order-card-reviewed">{t('reviewed')}</small>;
  if (chance === 'over') return <small className="order-card-reviewed is-expired">{t('expired')}</small>;
  return (
    <button type="button" className="order-card-review" onClick={onReview}>
      {t('review')}
      <span className="points-chip">
        +{REVIEW_POINTS}–{REVIEW_WITH_MEDIA_POINTS}
      </span>
    </button>
  );
};

export interface IOrderCardItemsProps {
  readonly items: Order['items'];
  readonly prices: ShownPrices;
  /** Only goods that arrived can be reviewed. */
  readonly chanceOf: ((productId: number) => ReviewChance) | undefined;
  readonly onReview: (productId: number) => void;
}

/** The goods of an order with what was paid for them. */
export const OrderCardItems = ({ items, prices, chanceOf, onReview }: IOrderCardItemsProps) => (
  <ul className="order-card-items">
    {items.map(({ id, productId, productName, imageUrl, quantity }, index) => {
      const line = prices.lines[index];
      return (
        <li key={id}>
          <span className="order-card-thumb">
            <ProductImage src={imageUrl} alt={productName} sizes="64px" className="object-contain" />
          </span>
          <span className="order-card-name">
            <Link href={`/shop/product/${String(productId)}`}>{productName}</Link>
            <small>× {quantity}</small>
            {chanceOf && (
              <Review
                chance={chanceOf(productId)}
                onReview={() => {
                  onReview(productId);
                }}
              />
            )}
          </span>
          {line && <OrderLinePrice className="order-card-price" line={line} />}
        </li>
      );
    })}
  </ul>
);
