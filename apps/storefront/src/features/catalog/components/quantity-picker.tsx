import { useTranslations } from 'next-intl';

export interface IQuantityPickerProps {
  readonly quantity: number;
  readonly stock: number;
  readonly onChange: (quantity: number) => void;
}

/** How many to buy, never more than there are. */
export const QuantityPicker = ({ quantity, stock, onChange }: IQuantityPickerProps) => {
  const t = useTranslations('catalog');
  return (
    <div className="product-quantity" role="group" aria-label={t('quantity')}>
      <button
        type="button"
        onClick={() => {
          onChange(quantity - 1);
        }}
        disabled={quantity <= 1}
        aria-label={t('decrease')}
      >
        −
      </button>
      <output aria-live="polite">{quantity}</output>
      <button
        type="button"
        onClick={() => {
          onChange(quantity + 1);
        }}
        disabled={quantity >= stock}
        aria-label={t('increase')}
      >
        +
      </button>
    </div>
  );
};
