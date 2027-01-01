import { useLocale, useTranslations } from 'next-intl';
import { compactCount, PriceTag } from '@/components/product/price-tag';
import { ProductStage } from '@/components/product/product-stage';
import { AddToBagButton } from '@/features/catalog/components/add-to-bag-button';
import { isEnglish } from '@/i18n/config';
import { Link } from '@/i18n/navigation';
import type { PartCardView } from '../utils/data';
import { nameIn } from '../utils/labels';
import { partPath } from '../utils/search';

const MODELS_SHOWN = 2;

export interface IPartCardProps {
  readonly part: PartCardView;
}

/** A part in the list: its photo, what it fits, its price and how many are left. */
export const PartCard = ({ part }: IPartCardProps) => {
  const t = useTranslations('parts');
  const tTile = useTranslations('productTile');
  const locale = isEnglish(useLocale()) ? 'en' : 'vi';
  const { id, slug, name, imageUrl, category, condition, modelNames, listPriceVnd, salePriceVnd, stock } = part;
  const isSoldOut = stock <= 0;
  const href = partPath(slug);
  const more = modelNames.length - MODELS_SHOWN;
  return (
    <article className={`mu-product product-tile group flex flex-col ${isSoldOut ? 'is-out-of-stock is-soldout' : ''}`}>
      <Link href={href} className="mu-product-photo overflow-hidden">
        <ProductStage
          src={imageUrl}
          alt={name}
          sizes="(min-width: 1440px) 320px, (min-width: 1024px) 28vw, (min-width: 640px) 33vw, 50vw"
          className="studio-card-stage"
        />
        <div className="product-tile-badges">
          <div className="tile-condition-badges">
            <span className="tile-condition">{nameIn(condition, locale)}</span>
          </div>
          {isSoldOut ? <span className="tile-soldout">{t('soldOut')}</span> : null}
          {!isSoldOut && part.discountPercent > 0 ? (
            <span className="tile-ribbon">-{part.discountPercent}%</span>
          ) : null}
        </div>
      </Link>
      <div className="product-tile-body">
        {category ? (
          <div className="product-tile-tags">
            <span>{nameIn(category, locale)}</span>
          </div>
        ) : null}
        <Link href={href} className="product-tile-name">
          {name}
        </Link>
        <p className="part-fits" title={modelNames.join(', ')}>
          {modelNames.length === 0
            ? t('fitsUnlisted')
            : `${t('fits', { names: modelNames.slice(0, MODELS_SHOWN).join(', ') })}${more > 0 ? ` +${String(more)}` : ''}`}
        </p>
        <div className="product-tile-pricing">
          <div className="product-tile-price">
            <PriceTag
              listPriceVnd={listPriceVnd}
              salePriceVnd={salePriceVnd}
              discountPercent={part.discountPercent}
              hasDiscountBadge={false}
            />
          </div>
          <div className="product-tile-availability">
            <p className="tile-meta">
              <span>{tTile('sold', { count: compactCount(part.sold, locale) })}</span>
              <span>{isSoldOut ? tTile('outOfStock') : t('left', { count: stock })}</span>
            </p>
          </div>
        </div>
        <div className="product-tile-footer">
          {isSoldOut ? (
            <Link href={href} className="product-tile-alert-btn">
              {t('view')}
            </Link>
          ) : (
            <AddToBagButton product={{ productId: id, name, priceVnd: salePriceVnd, stock }} />
          )}
        </div>
      </div>
    </article>
  );
};
