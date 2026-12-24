'use client';

import { Button } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { type Restock, useRestocks } from './saved-products.island';

const stateOf = ({ isActive, notifiedAt }: Restock): 'alertWaiting' | 'alertSent' | 'alertOff' => {
  if (isActive) return 'alertWaiting';
  return notifiedAt === null ? 'alertOff' : 'alertSent';
};

/** The sold-out products a customer asked about; nothing for who never asked. */
export const RestockListIsland = () => {
  const t = useTranslations('saved');
  const { items = [], isBusy, toggle } = useRestocks();
  if (items.length === 0) return null;

  return (
    <section
      aria-labelledby="restocks-title"
      className="mt-8 rounded-panel border border-ivory-line bg-surface p-5 shadow-mu-sm"
    >
      <h2 id="restocks-title" className="text-title-xsm font-semibold text-navy-950">
        {t('alertsTitle')}
      </h2>
      <p className="mt-1 text-sm text-muted">{t('alertNote')}</p>
      <ul className="mt-3 divide-y divide-ivory-line">
        {items.map((restock) => {
          const { productId, isActive, product } = restock;
          return (
            <li key={productId} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                {product ? (
                  <Link
                    href={`/shop/product/${String(productId)}`}
                    className="font-medium wrap-anywhere text-ink hover:text-brand hover:underline"
                  >
                    {product.name}
                  </Link>
                ) : (
                  <p className="font-medium text-muted">{t('alertGone')}</p>
                )}
                <p className="text-sm text-muted">{t(stateOf(restock))}</p>
              </div>
              {isActive ? (
                <Button
                  type="button"
                  variant="ghost"
                  isLoading={isBusy(productId)}
                  aria-label={t('stopAlertOf', { name: product?.name ?? t('alertGone') })}
                  onClick={() => void toggle(productId)}
                >
                  {t('stopAlert')}
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
};
