import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { PromoIcon } from '@/components/icons/promo-icon';
import { ProductImage } from './product-image';

interface IIncludedGift {
  readonly giftId: number;
  readonly name: string;
  readonly imageUrl: string | null;
  readonly quantity: number;
}

export interface IGiftThumbProps {
  readonly imageUrl: string | null;
  readonly name: string;
  readonly size: 'default' | 'compact';
}

/** Picture of a gift, or a quiet gift icon of the same size when it has no picture. */
export const GiftThumb = ({ imageUrl, name, size }: IGiftThumbProps) => {
  const src = imageUrl?.trim();
  const isCompact = size === 'compact';
  if (!src) {
    return (
      <span className="included-gift-thumb is-fallback" aria-hidden="true">
        <PromoIcon name="gift" size={isCompact ? 18 : 22} />
      </span>
    );
  }
  return (
    <span className="included-gift-thumb">
      <ProductImage src={src} alt={name} sizes={isCompact ? '40px' : '56px'} className="object-contain" />
    </span>
  );
};

interface IIncludedGiftsProps {
  readonly gifts: readonly IIncludedGift[];
  /** Cart shows regular rows; confirmation, order history, details and thank-you show them smaller. */
  readonly size?: 'default' | 'compact';
  readonly heading?: 'h3' | 'h4';
  readonly className?: string;
}

/** Free gifts the server attaches to a bag or an order; never interactive and never counted as items. */
export const IncludedGifts = ({
  gifts,
  size = 'default',
  heading: Heading = 'h3',
  className = '',
}: IIncludedGiftsProps) => {
  const t = useTranslations('product.gifts');
  const titleId = useId();
  if (gifts.length === 0) return null;

  return (
    <section className={`included-gifts is-${size} ${className}`.trim()} aria-labelledby={titleId}>
      <Heading id={titleId} className="included-gifts-title">
        {t('title')}
      </Heading>
      <ul className="included-gifts-list">
        {gifts.map(({ giftId, name, imageUrl, quantity }) => (
          <li key={giftId} className="included-gift-row">
            <GiftThumb imageUrl={imageUrl} name={name} size={size} />
            <div className="included-gift-copy">
              <span className="included-gift-name">{name}</span>
              <span className="included-gift-qty">× {quantity}</span>
            </div>
            <span className="included-gift-price">{t('free')}</span>
          </li>
        ))}
      </ul>
    </section>
  );
};
