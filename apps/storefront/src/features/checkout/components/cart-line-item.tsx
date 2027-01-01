import { memberPriceVnd } from '@mu/domain';
import { useTranslations } from 'next-intl';
import { LineIcon } from '@/components/icons/line-icon';
import { ProductImage } from '@/components/product/product-image';
import { type IBagItem, MAX_LINE_QUANTITY } from '@/features/bag/utils/bag';
import { useBag } from '@/features/bag/hooks/use-bag';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/hooks/use-shop-format';
import { type CartLineView, hasMemberPrice } from '../utils/checkout';

type LineProduct = NonNullable<CartLineView['product']>;

const LinePrice = ({ product, unitVnd }: { readonly product: LineProduct; readonly unitVnd: number }) => {
  const t = useTranslations('checkout');
  const { money } = useShopFormat();
  const priceVnd = product.salePriceVnd;
  return (
    <p className="cart-line-price">
      <strong>{money(unitVnd)}</strong>
      {unitVnd < priceVnd && (
        <>
          <s aria-label={t('listPrice')}>{money(priceVnd)}</s>
          <span className="cart-line-off" title={t('memberPrice')}>
            -10%
          </span>
        </>
      )}
      {hasMemberPrice(product) && unitVnd === priceVnd && (
        <span className="cart-line-member">
          {t('memberPrice')} {money(memberPriceVnd(priceVnd))}
        </span>
      )}
    </p>
  );
};

const LineMeta = ({ product }: { readonly product: LineProduct }) => {
  const t = useTranslations('checkout');
  const tConditions = useTranslations('conditions');
  const { condition, conditionLabels, brandName } = product;
  return (
    <p className="cart-line-meta">
      {t('brand')}: {brandName}
      {condition !== 'new' && (
        <>
          {' '}
          <span className={`condition-chip is-${condition}`}>
            {[tConditions.has(condition) ? tConditions(condition) : condition, ...conditionLabels].join(' · ')}
          </span>
        </>
      )}
    </p>
  );
};

export interface ICartLineItemProps {
  readonly item: IBagItem;
  /** What the server says about it; not there yet for a product that was just added. */
  readonly line: CartLineView | undefined;
  /** The member code applies to this bag, so goods of the shop show their member price. */
  readonly isMemberPriced: boolean;
}

export const CartLineItem = ({ item: { productId, quantity }, line, isMemberPriced }: ICartLineItemProps) => {
  const t = useTranslations('checkout');
  const { money } = useShopFormat();
  const { setQuantity } = useBag();
  if (!line) return null;
  const { product, status, availableStock } = line;
  const name = product?.name ?? t('product');
  const isGone = status === 'UNAVAILABLE' || status === 'OUT_OF_STOCK';
  const most = availableStock > 0 ? Math.min(MAX_LINE_QUANTITY, availableStock) : quantity;
  const priceVnd = product?.salePriceVnd ?? 0;
  const unitVnd = product && isMemberPriced && hasMemberPrice(product) ? memberPriceVnd(priceVnd) : priceVnd;
  const path = `/shop/product/${String(productId)}`;

  return (
    <article className={`cart-line-item ${isGone ? 'is-unavailable' : ''}`}>
      <Link href={path} className="cart-line-photo">
        <ProductImage src={product?.imageUrl} alt={name} sizes="88px" className="object-contain" />
      </Link>
      <div className="cart-line-copy">
        <Link href={path} className="cart-line-name">
          {name}
        </Link>
        {product && <LineMeta product={product} />}
        {product && <LinePrice product={product} unitVnd={unitVnd} />}
        {product && product.partnerId !== null && <p className="text-sm text-brand">{t('partnerItem')}</p>}
        {status !== 'OK' && <p className="text-sm font-medium text-danger">{t(`lineStatus.${status}`)}</p>}
        <div className="cart-line-controls">
          <div className="cart-quantity">
            <button
              type="button"
              className="cart-quantity-button"
              onClick={() => {
                setQuantity(productId, quantity - 1);
              }}
              disabled={quantity <= 1 || isGone}
              aria-label={t('decreaseItem', { name })}
            >
              −
            </button>
            <output aria-label={t('quantityOf', { name })}>{quantity}</output>
            <button
              type="button"
              className="cart-quantity-button"
              onClick={() => {
                setQuantity(productId, quantity + 1);
              }}
              disabled={quantity >= most || isGone}
              aria-label={t('increaseItem', { name })}
            >
              +
            </button>
          </div>
          {status === 'INSUFFICIENT_STOCK' && availableStock > 0 && (
            <button
              type="button"
              className="text-sm font-medium text-brand-hover hover:underline max-[640px]:min-h-11"
              onClick={() => {
                setQuantity(productId, Math.min(quantity, availableStock));
              }}
            >
              {t('reduce', { count: Math.min(quantity, availableStock) })}
            </button>
          )}
          <button
            type="button"
            className="cart-line-remove"
            onClick={() => {
              setQuantity(productId, 0);
            }}
            aria-label={t('removeItem', { name })}
          >
            <LineIcon name="close" size={14} />
            {t('remove')}
          </button>
        </div>
      </div>
      <p className={`cart-line-total${status === 'OK' ? '' : ' line-through'}`}>{money(unitVnd * quantity)}</p>
    </article>
  );
};
