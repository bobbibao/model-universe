import { formatVnd } from '@mu/ui';
import { useLocale, useTranslations } from 'next-intl';
import { type CSSProperties, useState } from 'react';
import { isEnglish } from '@/i18n/config';

type PriceField = 'maxPrice' | 'minPrice';

export interface IPriceRangeProps {
  readonly minPrice: number;
  readonly maxPrice: number;
  /** The dearest product; 0 while there is none. */
  readonly limitVnd: number;
  readonly onChange: (field: PriceField, priceVnd: number) => void;
}

/** Two handles on one line and the same two prices to type. */
export const PriceRange = ({ minPrice, maxPrice, limitVnd, onChange }: IPriceRangeProps) => {
  const t = useTranslations('catalog');
  const uiLocale = isEnglish(useLocale()) ? 'en' : 'vi';
  // What is typed is shown as it is until the field is left, also when it is no price yet.
  const [typed, setTyped] = useState<Partial<Record<PriceField, string>>>({});
  const isEmpty = limitVnd === 0;
  const percentOf = (priceVnd: number, whenEmpty: number): string =>
    `${String(isEmpty ? whenEmpty : (priceVnd / limitVnd) * 100)}%`;
  const slide = (field: PriceField, priceVnd: number): void => {
    const bounded = Math.max(0, Math.min(limitVnd, Math.round(priceVnd)));
    onChange(field, field === 'minPrice' ? Math.min(bounded, maxPrice) : Math.max(bounded, minPrice));
  };
  const handleTyping = (field: PriceField, text: string): void => {
    setTyped({ ...typed, [field]: text });
    const priceVnd = Number(text);
    const isPrice = text !== '' && Number.isSafeInteger(priceVnd) && priceVnd >= 0 && priceVnd <= limitVnd;
    if (isPrice && (field === 'minPrice' ? priceVnd <= maxPrice : priceVnd >= minPrice)) onChange(field, priceVnd);
  };
  const finish = (field: PriceField): void => {
    const text = typed[field];
    setTyped({ ...typed, [field]: undefined });
    if (text === undefined) return;
    if (text.trim() === '') {
      slide(field, field === 'minPrice' ? 0 : limitVnd);
      return;
    }
    const priceVnd = Number(text);
    if (Number.isFinite(priceVnd)) slide(field, priceVnd);
  };

  return (
    <fieldset className="catalog-price-range">
      <legend>{t('priceRange')}</legend>
      <div
        className="catalog-range-track"
        style={{ '--range-start': percentOf(minPrice, 0), '--range-end': percentOf(maxPrice, 100) } as CSSProperties}
      >
        <input
          aria-label={t('minPrice')}
          id="filter-min-price"
          type="range"
          min="0"
          max={limitVnd}
          step="1"
          value={minPrice}
          disabled={isEmpty}
          onChange={(event) => {
            slide('minPrice', Number(event.target.value));
          }}
          aria-valuetext={formatVnd(minPrice, uiLocale)}
          aria-valuemax={maxPrice}
          style={{ zIndex: minPrice > limitVnd / 2 ? 3 : 2 }}
        />
        <input
          aria-label={t('maxPrice')}
          id="filter-price"
          type="range"
          min="0"
          max={limitVnd}
          step="1"
          value={maxPrice}
          disabled={isEmpty}
          onChange={(event) => {
            slide('maxPrice', Number(event.target.value));
          }}
          aria-valuetext={formatVnd(maxPrice, uiLocale)}
          aria-valuemin={minPrice}
        />
      </div>
      <div className="catalog-price-inputs">
        <label htmlFor="filter-min-price-input">
          {t('minPrice')}
          <input
            id="filter-min-price-input"
            type="number"
            inputMode="numeric"
            min="0"
            max={maxPrice}
            step="1"
            disabled={isEmpty}
            value={typed.minPrice ?? minPrice}
            onChange={(event) => {
              handleTyping('minPrice', event.target.value);
            }}
            onBlur={() => {
              finish('minPrice');
            }}
          />
        </label>
        <span aria-hidden="true">→</span>
        <label htmlFor="filter-max-price-input">
          {t('maxPrice')}
          <input
            id="filter-max-price-input"
            type="number"
            inputMode="numeric"
            min={minPrice}
            max={limitVnd}
            step="1"
            disabled={isEmpty}
            value={typed.maxPrice ?? maxPrice}
            onChange={(event) => {
              handleTyping('maxPrice', event.target.value);
            }}
            onBlur={() => {
              finish('maxPrice');
            }}
          />
        </label>
      </div>
    </fieldset>
  );
};
