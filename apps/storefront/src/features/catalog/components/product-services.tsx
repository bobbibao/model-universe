'use client';

import { useTranslations } from 'next-intl';
import { PromoIcon } from '@/components/promo-icon';
import { signInPath } from '@/features/session/utils/return-path';
import { useSession } from '@/features/session/components/session-provider';
import { Link } from '@/i18n/navigation';

const OWN_SERVICES = [
  ['sell', 'ownSell'],
  ['trade', 'ownTrade'],
  ['pawn', 'ownPawn'],
] as const;

/** For somebody who has this model already: each way starts with it chosen. */
export const OwnModelLinks = ({ productId }: { readonly productId: number }) => {
  const t = useTranslations('catalog');
  const { status } = useSession();
  return (
    <nav className="product-own-services" aria-label={t('ownServicesTitle')}>
      <span>{t('ownServicesTitle')}</span>
      <div>
        {OWN_SERVICES.map(([service, label]) => {
          const target = `/services/${service}?mau=${String(productId)}`;
          return (
            <Link key={service} href={status === 'signed-in' ? target : signInPath(target)}>
              {t(label)}
            </Link>
          );
        })}
      </div>
    </nav>
  );
};

const PROMISES = [
  ['truck', 'shippingService', 'shippingServiceNote'],
  ['coin', 'paymentService', 'paymentServiceNote'],
  ['package', 'returnsService', 'returnsServiceNote'],
] as const;

export const ShoppingPromises = () => {
  const t = useTranslations('commerceUX');
  return (
    <ul className="product-service-strip" aria-label={t('shoppingServices')}>
      {PROMISES.map(([icon, title, note]) => (
        <li key={title}>
          <PromoIcon name={icon} size={20} />
          <div>
            <strong>{t(title)}</strong>
            <span>{t(note)}</span>
          </div>
        </li>
      ))}
    </ul>
  );
};
