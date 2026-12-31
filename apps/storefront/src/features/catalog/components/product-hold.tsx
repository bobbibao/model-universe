import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useToast } from '@/components/feedback/toast';
import { PromoIcon } from '@/components/icons/promo-icon';
import { useSession } from '@/features/session/components/session-provider';
import { signInPath } from '@/features/session/utils/return-path';
import { useRefusalText } from '@/hooks/use-refusal-text';
import { Link, useRouter } from '@/i18n/navigation';
import type { ProductUnitView } from '../utils/data';

const HoldRequestDialog = dynamic(
  () => import('@/features/holds/components/hold-request-dialog').then((panel) => panel.HoldRequestDialog),
  { ssr: false },
);

export interface IProductHoldProps {
  readonly unit: ProductUnitView;
  readonly quantity: number;
  readonly path: string;
}

/** A deposit keeps the goods for a while. */
export const ProductHold = ({ unit, quantity, path }: IProductHoldProps) => {
  const t = useTranslations('catalog');
  const tCommon = useTranslations('common');
  const refusalText = useRefusalText('saved.refusals');
  const { notify } = useToast();
  const router = useRouter();
  const { status, error, refresh } = useSession();
  const [isWanted, setIsWanted] = useState(false);
  const isInStock = unit.stock > 0;

  // Somebody may press before the page knows who it is.
  useEffect(() => {
    if (!isWanted || status === 'loading' || status === 'signed-in') return;
    setIsWanted(false);
    if (status === 'failed') {
      notify({
        tone: 'danger',
        title: refusalText(error),
        action: {
          label: tCommon('retry'),
          onClick: () => {
            void refresh();
          },
        },
      });
      return;
    }
    router.push(signInPath(path));
  }, [isWanted, status, error, refresh, notify, refusalText, tCommon, router, path]);

  return (
    <>
      <div className="product-hold-entry">
        <button
          type="button"
          className="product-hold-button"
          disabled={!isInStock}
          aria-describedby="product-hold-hint"
          onClick={() => {
            setIsWanted(true);
          }}
        >
          <PromoIcon name="calendar" size={19} />
          <span>
            <strong>
              {t('reserve')}
              <PromoIcon name="arrow" size={15} />
            </strong>
            <small id="product-hold-hint">{t(isInStock ? 'reserveHint' : 'reserveUnavailable')}</small>
          </span>
        </button>
        <Link className="product-hold-manage" href="/reservations">
          {t('manageHolds')}
        </Link>
      </div>
      {isWanted && status === 'signed-in' ? (
        <HoldRequestDialog
          productId={unit.id}
          quantity={quantity}
          productName={unit.name}
          productImage={unit.imageUrl}
          unitPriceVnd={unit.listPriceVnd}
          onClose={() => {
            setIsWanted(false);
          }}
        />
      ) : null}
    </>
  );
};
