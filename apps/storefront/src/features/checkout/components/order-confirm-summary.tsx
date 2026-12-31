import { useTranslations } from 'next-intl';
import { LineIcon } from '@/components/icons/line-icon';
import { IncludedGifts } from '@/components/product/included-gifts';
import { ProductImage } from '@/components/product/product-image';
import { useShopFormat } from '@/hooks/use-shop-format';
import { type CartQuote, type DeliveryOffer, isMemberCode, tierOfBenefit } from '../utils/checkout';

const MOST_THUMBS = 4;

export interface IOrderConfirmSummaryProps {
  readonly quote: CartQuote;
  readonly itemCount: number;
  /** `null` for an order that is collected at the shop. */
  readonly offer: DeliveryOffer | null;
  readonly recipient: string;
  readonly address: string;
  readonly visit?: string | undefined;
  readonly totalVnd: number;
  readonly upfrontVnd: number;
}

const Thumbs = ({ lines }: Pick<CartQuote, 'lines'>) => {
  const shown = lines.slice(0, MOST_THUMBS);
  return (
    <div className="order-confirm-thumbs">
      {shown.map(({ productId, product, quantity }) => (
        <span key={productId} title={`${String(quantity)} × ${product?.name ?? ''}`}>
          <ProductImage src={product?.imageUrl} alt={product?.name ?? ''} sizes="48px" className="object-contain" />
          {quantity > 1 && <b>×{quantity}</b>}
        </span>
      ))}
      {lines.length > shown.length && <span className="is-more">+{lines.length - shown.length}</span>}
    </div>
  );
};

/** The goods at their list price and each benefit on a line of its own. */
const BenefitRows = ({ quote }: Pick<IOrderConfirmSummaryProps, 'quote'>) => {
  const t = useTranslations('checkout.confirmSummary');
  const tTiers = useTranslations('tiers');
  const { money } = useShopFormat();
  const { couponCode, voucherDiscountVnd, rank, rankDiscountVnd, shippingDiscountVnd, subtotalVnd } = quote;
  if (voucherDiscountVnd + rankDiscountVnd + shippingDiscountVnd === 0) return null;
  const rows = [
    [isMemberCode(couponCode) ? t('member') : t('voucher', { code: couponCode ?? '' }), voucherDiscountVnd],
    [rank ? t('rank', { tier: tTiers(tierOfBenefit(rank.code)) }) : '', rankDiscountVnd],
    [t('shipDiscount'), shippingDiscountVnd],
  ] as const;
  return (
    <>
      <div className="is-detail">
        <dt>{t('goods')}</dt>
        <dd>{money(subtotalVnd)}</dd>
      </div>
      {rows.map(([label, amountVnd]) =>
        amountVnd > 0 ? (
          <div key={label} className="is-detail is-saving">
            <dt>{label}</dt>
            <dd>-{money(amountVnd)}</dd>
          </div>
        ) : null,
      )}
    </>
  );
};

/** The order at a glance before paying: what, where and how it arrives, what is paid now and what later. */
export const OrderConfirmSummary = ({
  quote,
  itemCount,
  offer,
  recipient,
  address,
  visit,
  totalVnd,
  upfrontVnd,
}: IOrderConfirmSummaryProps) => {
  const t = useTranslations('checkout.confirmSummary');
  const { money } = useShopFormat();
  const { isOnlinePayment, earnedPoints } = quote;
  const balanceVnd = totalVnd - upfrontVnd;

  return (
    <div className="order-confirm">
      <section className="order-confirm-items">
        <Thumbs lines={quote.lines} />
        <strong>{t('items', { count: itemCount })}</strong>
      </section>
      <IncludedGifts gifts={quote.gifts} size="compact" className="order-confirm-gifts" />

      <section className="order-confirm-row">
        <LineIcon name={offer ? 'truck' : 'pin'} size={18} />
        <div>
          <small>{t(offer ? 'deliverTo' : 'collectAt')}</small>
          <strong>{recipient}</strong>
          <span>{address}</span>
          {visit && <span className="order-confirm-visit">{visit}</span>}
        </div>
      </section>

      <section className="order-confirm-row">
        <LineIcon name="box" size={18} />
        <div className="order-confirm-line">
          <span>
            {offer ? (offer.carrier?.carrierName ?? t('shipping')) : t('noShipping')}
            {offer && offer.parcels > 1 && <small> · {t('parcels', { count: offer.parcels })}</small>}
          </span>
          <b>{offer && offer.feeVnd > 0 ? money(offer.feeVnd) : t('free')}</b>
        </div>
      </section>

      <dl className="order-confirm-money">
        <BenefitRows quote={quote} />
        <div>
          <dt>{t('total')}</dt>
          <dd>{money(totalVnd)}</dd>
        </div>
        <div className="is-now">
          <dt>{t(isOnlinePayment ? 'payNowQr' : 'payNow')}</dt>
          <dd>{money(upfrontVnd)}</dd>
        </div>
        <div>
          <dt>{t(offer ? 'later' : 'laterAtShop')}</dt>
          <dd>{balanceVnd > 0 ? money(balanceVnd) : t('nothing')}</dd>
        </div>
      </dl>
      {earnedPoints > 0 && <p className="order-confirm-points">{t('points', { points: earnedPoints })}</p>}
      <p className="order-confirm-note">{t(isOnlinePayment ? 'noteQr' : 'note')}</p>
    </div>
  );
};
