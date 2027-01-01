import { useTranslations } from 'next-intl';
import { useSession } from '@/features/session/components/session-provider';
import { useWishlist } from './saved-products';

export interface IWishlistErrorProps {
  readonly className?: string;
}

/** Shows the wishlist load error and a retry action on product cards and product pages. */
export const WishlistError = ({ className = 'product-detail-saved-error' }: IWishlistErrorProps) => {
  const tCommon = useTranslations('common');
  const { status } = useSession();
  const { items, error, errorText, isLoading, reload } = useWishlist();

  if (status !== 'signed-in' || items !== undefined || error === undefined) return null;

  return (
    <div role="alert" className={className}>
      <span>{errorText ?? tCommon('error')}</span>
      <button
        type="button"
        disabled={isLoading}
        onClick={() => {
          void reload();
        }}
      >
        {isLoading ? tCommon('loading') : tCommon('retry')}
      </button>
    </div>
  );
};
