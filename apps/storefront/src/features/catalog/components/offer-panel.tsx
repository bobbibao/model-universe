import { earnedPoints, freeShippingFor, memberPriceVnd } from '@mu/domain';
import { useCountdown } from '@mu/ui';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { compactCount, PriceTag } from '@/components/product/price-tag';
import { PromoIcon, type PromoIconName } from '@/components/icons/promo-icon';
import { useFreeShipping } from '@/features/promotions/components/shop-offers';
import { Link } from '@/i18n/navigation';
import { useShopFormat } from '@/hooks/use-shop-format';
import type { ProductUnitView } from '../utils/data';

const SCARCE_FROM = 3;

interface IOffer {
  readonly icon: PromoIconName;
  readonly title: string;
  readonly text: string;
}

interface IUnitProps {
  readonly unit: ProductUnitView;
}

const isOnSale = ({ discountPercent, salePriceVnd, listPriceVnd }: ProductUnitView): boolean =>
  discountPercent > 0 && salePriceVnd < listPriceVnd;

/** What a member pays: the price of a sale, else 10% less with the free member code. */
export const memberPaysVnd = (unit: ProductUnitView): number =>
  isOnSale(unit) || unit.partnerId !== null ? unit.salePriceVnd : memberPriceVnd(unit.listPriceVnd);

const useOffers = (unit: ProductUnitView): readonly IOffer[] => {
  const t = useTranslations('product.offer');
  const { money } = useShopFormat();
  const paidVnd = unit.salePriceVnd;
  const freeship = freeShippingFor(useFreeShipping(), paidVnd);
  const points = earnedPoints(memberPaysVnd(unit));
  return [
    ...(isOnSale(unit)
      ? []
      : [
          {
            icon: 'crown' as const,
            title: t('memberTitle', { price: money(memberPriceVnd(unit.listPriceVnd)) }),
            text: t('memberText'),
          },
        ]),
    ...(freeship
      ? [
          {
            icon: 'truck' as const,
            title:
              paidVnd >= freeship.minOrderVnd
                ? t('freeshipTitle', { amount: money(freeship.maxShippingVnd) })
                : t('freeshipLater'),
            text: t(paidVnd >= freeship.minOrderVnd ? 'freeshipText' : 'freeshipLaterText', {
              code: freeship.code,
              amount: money(freeship.minOrderVnd),
            }),
          },
        ]
      : []),
    ...(points > 0 ? [{ icon: 'coin' as const, title: t('pointsTitle', { points }), text: t('pointsText') }] : []),
  ];
};

const SaleBar = ({ unit: { saleEventId, discountEndsAt } }: IUnitProps) => {
  const t = useTranslations('product.offer');
  const countdown = useCountdown(discountEndsAt);
  return (
    <div className="offer-flash">
      <span className="offer-flash-title">
        <PromoIcon name="bolt" size={16} />
        {saleEventId === null ? t('onSale') : 'Flash Sale'}
      </span>
      {countdown ? (
        <span className="offer-flash-clock">
          {t('endsIn')}
          {countdown.days > 0 ? <b>{t('days', { count: countdown.days })}</b> : null}
          {countdown.clock.split(':').map((part, index) => (
            <b key={index}>{part}</b>
          ))}
        </span>
      ) : null}
    </div>
  );
};

const Stock = ({ unit: { stock } }: IUnitProps) => {
  const t = useTranslations('product.offer');
  if (stock <= 0)
    return (
      <span className="is-soldout">
        <i className="soldout-dot" aria-hidden="true" />
        {t('soldOut')}
      </span>
    );
  if (stock > SCARCE_FROM) return <span>{t('inStock')}</span>;
  return (
    <span className="is-scarce">
      <i aria-hidden="true" />
      {t('left', { count: stock })}
    </span>
  );
};

const Benefits = ({ unit }: IUnitProps) => {
  const t = useTranslations('product.offer');
  const tUx = useTranslations('commerceUX');
  const offers = useOffers(unit);
  return (
    <details className="offer-benefits">
      <summary>
        {tUx('availableOffers')}
        <span>
          {offers.length} <span aria-hidden="true">＋</span>
        </span>
      </summary>
      <ul className="offer-list">
        {offers.map(({ icon, title, text }) => (
          <li key={icon}>
            <span className="offer-list-icon">
              <PromoIcon name={icon} size={18} />
            </span>
            <span>
              <strong>{title}</strong>
              <small>{text}</small>
            </span>
          </li>
        ))}
      </ul>
      <Link href="/uu-dai" className="offer-more">
        <PromoIcon name="ticket" size={16} />
        {t('more')}
        <PromoIcon name="arrow" size={16} />
      </Link>
    </details>
  );
};

interface IOfferPanelProps extends IUnitProps {
  readonly gifts?: ReactNode;
}

/** What the chosen one costs, how many are left, and what somebody who buys it at the shop gets beside it. */
export const OfferPanel = ({ unit, gifts }: IOfferPanelProps) => {
  const t = useTranslations('product.offer');
  const tTile = useTranslations('productTile');
  const locale = useLocale();
  const { money } = useShopFormat();
  const isShopOwned = unit.partnerId === null;
  const { listPriceVnd, salePriceVnd, discountPercent, sold } = unit;
  return (
    <section className="offer-panel" aria-label={t('label')}>
      {isOnSale(unit) ? <SaleBar unit={unit} /> : null}
      <div className="offer-body">
        <PriceTag
          listPriceVnd={listPriceVnd}
          salePriceVnd={salePriceVnd}
          discountPercent={discountPercent}
          size="detail"
          hasMemberPrice={isShopOwned}
        />
        <p className="offer-proof">
          {sold > 0 ? (
            <span>
              <PromoIcon name="bag" size={15} />
              {tTile('sold', { count: compactCount(sold, locale) })}
            </span>
          ) : null}
          <Stock unit={unit} />
        </p>
        {isOnSale(unit) ? (
          <p className="offer-saving">
            {t('saving')} <strong>{money(listPriceVnd - salePriceVnd)}</strong>
          </p>
        ) : null}
      </div>
      {gifts}
      {isShopOwned ? <Benefits unit={unit} /> : <p className="offer-note">{t('partnerNote')}</p>}
    </section>
  );
};
