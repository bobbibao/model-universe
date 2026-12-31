import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { type IBagProduct, useAddToBag } from '@/features/bag/hooks/use-add-to-bag';

const ADDED_FOR_MS = 1400;

export interface IAddToBagButtonProps {
  readonly product: IBagProduct;
}

/** Puts one into the bag from a card and says so for a moment. */
export const AddToBagButton = ({ product }: IAddToBagButtonProps) => {
  const t = useTranslations('productTile');
  const add = useAddToBag();
  const [isAdded, setIsAdded] = useState(false);

  useEffect(() => {
    if (!isAdded) return undefined;
    const timer = setTimeout(() => {
      setIsAdded(false);
    }, ADDED_FOR_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [isAdded]);

  const addOne = (): void => {
    if (add(product)) setIsAdded(true);
  };

  return (
    <button
      type="button"
      className={`product-tile-cart-btn ${isAdded ? 'is-added' : ''}`}
      onClick={addOne}
      aria-label={t(isAdded ? 'addedLabel' : 'add')}
    >
      <span className="product-tile-cart-icon" aria-hidden="true">
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={isAdded ? 2.5 : 2}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {isAdded ? (
            <path d="M20 6 9 17l-5-5" />
          ) : (
            <>
              <circle cx="9" cy="21" r="1" />
              <circle cx="20" cy="21" r="1" />
              <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
            </>
          )}
        </svg>
      </span>
      <span className="product-tile-cart-text">{t(isAdded ? 'added' : 'add')}</span>
    </button>
  );
};
