import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { PromoIcon } from '@/components/icons/promo-icon';
import { useFreeShipping } from '@/features/promotions/components/shop-offers';
import { signInPath } from '@/features/session/utils/return-path';
import { Link } from '@/i18n/navigation';
import { freeShippingFor, nextFreeShipping } from '@mu/domain';
import { useShopFormat } from '@/hooks/use-shop-format';

const FULL = 100;

const strong = (words: ReactNode) => <strong>{words}</strong>;

export interface IFreeshipProgressProps {
  readonly subtotalVnd: number;
  readonly appliedVnd: number;
  readonly isGuest: boolean;
  readonly hasFee: boolean;
}

/** How far the bag is from the next code with free shipping. The best one is applied by itself. */
export const FreeshipProgress = ({ subtotalVnd, appliedVnd, isGuest, hasFee }: IFreeshipProgressProps) => {
  const t = useTranslations('freeshipProgress');
  const { money } = useShopFormat();
  const tiers = useFreeShipping();
  const next = nextFreeShipping(tiers, subtotalVnd);
  const reached = tiers.some(({ minOrderVnd }) => subtotalVnd >= minOrderVnd)
    ? freeShippingFor(tiers, subtotalVnd)
    : undefined;
  // Without a code for everybody there is nothing to buy towards; one that was won still counts.
  if (tiers.length === 0 && appliedVnd === 0) return null;
  const topOrderVnd = Math.max(...tiers.map(({ minOrderVnd }) => minOrderVnd));
  const shareOf = (amountVnd: number): string => `${String(Math.min(FULL, (amountVnd / topOrderVnd) * FULL))}%`;
  const isDone = appliedVnd > 0 || !next;

  const text = (): ReactNode => {
    if (appliedVnd > 0) return t.rich('applied', { amount: money(appliedVnd), b: strong });
    if (next) {
      const missing = money(next.minOrderVnd - subtotalVnd);
      return t.rich('missing', { amount: missing, limit: money(next.maxShippingVnd), b: strong });
    }
    return t.rich(isGuest || hasFee ? 'reached' : 'waiting', { limit: money(reached?.maxShippingVnd ?? 0), b: strong });
  };

  return (
    <div className={`freeship-progress${isDone ? ' is-reached' : ''}`}>
      <p>
        <PromoIcon name={isDone ? 'check' : 'truck'} size={15} />
        <span>{text()}</span>
        {reached && isGuest ? (
          <Link href={signInPath('/cart')}>{t('signIn')}</Link>
        ) : (
          next && <Link href="/cua-hang">{t('more')}</Link>
        )}
      </p>
      {next && (
        <div className="freeship-bar" aria-hidden="true">
          <i style={{ width: shareOf(subtotalVnd) }} />
          {tiers.map(({ code, minOrderVnd, maxShippingVnd }) => (
            <b
              key={code}
              className={subtotalVnd >= minOrderVnd ? 'is-hit' : ''}
              style={{ left: shareOf(minOrderVnd) }}
              title={`${money(minOrderVnd)} → ${money(maxShippingVnd)}`}
            />
          ))}
        </div>
      )}
    </div>
  );
};
