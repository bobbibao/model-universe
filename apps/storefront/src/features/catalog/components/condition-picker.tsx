import { useTranslations } from 'next-intl';
import { ProductImage } from '@/components/product/product-image';
import { useShopFormat } from '@/hooks/use-shop-format';
import { itemTypeLabel } from '../utils/condition-label';
import type { ProductUnitView } from '../utils/data';
import { memberPaysVnd } from './offer-panel';

export interface IConditionPickerProps {
  readonly units: readonly ProductUnitView[];
  readonly selected: ProductUnitView;
  readonly onSelect: (unitId: number) => void;
}

interface IUnitProps {
  readonly unit: ProductUnitView;
}

const OptionCard = ({ unit }: IUnitProps) => {
  const t = useTranslations('catalog');
  const tProduct = useTranslations('product.units');
  const { locale, money } = useShopFormat();
  const { itemType, conditionPercent, conditionLabels, conditionNote, stock } = unit;
  return (
    <span className="condition-option-card">
      <span className="condition-option-radio" aria-hidden="true" />
      <span className="condition-option-image" aria-hidden="true">
        <ProductImage src={unit.imageUrl} alt="" sizes="48px" className="object-contain" />
      </span>
      <span className="condition-option-description">
        <span className={`condition-chip is-${itemType}`}>
          {itemTypeLabel(itemType, locale)}
          {conditionPercent ? ` · ${String(conditionPercent)}%` : ''}
        </span>
        <span className="condition-option-note">
          {[conditionLabels.join(' · '), conditionNote].find(Boolean) ?? tProduct('noIssues')}
        </span>
      </span>
      <span className="condition-option-price">
        <strong>{money(memberPaysVnd(unit))}</strong>
        <small className={stock > 0 ? 'is-available' : ''}>
          {stock > 0 ? t('conditionStock', { count: stock }) : t('conditionSoldOut')}
        </small>
      </span>
    </span>
  );
};

const useFacts = (unit: ProductUnitView): readonly string[] => {
  const t = useTranslations('catalog');
  const tProduct = useTranslations('product.units');
  const { itemType, conditionLabels, conditionPercent, conditionNote, missingAccessories, defects } = unit;
  return [
    ...conditionLabels,
    ...(conditionPercent ? [tProduct('percent', { percent: conditionPercent })] : []),
    ...(conditionNote ? [conditionNote] : []),
    ...(missingAccessories.length > 0 ? [`${t('missingAccessories')}: ${missingAccessories.join(', ')}`] : []),
    ...(itemType !== 'new' && defects.length > 0 ? [`${t('defects')}: ${defects.join(', ')}`] : []),
  ];
};

const Details = ({ unit, isOnlyOne }: IUnitProps & { readonly isOnlyOne: boolean }) => {
  const t = useTranslations('product.units');
  const { locale } = useShopFormat();
  const facts = useFacts(unit);
  const className = `condition-details is-${unit.itemType}`;
  if (facts.length > 0)
    return (
      <details className={className}>
        <summary>{t('view')}</summary>
        <ul>
          {facts.map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      </details>
    );
  return isOnlyOne ? (
    <div className={className}>
      <span className={`condition-chip is-${unit.itemType}`}>{itemTypeLabel(unit.itemType, locale)}</span>
      <p>{t('noIssues')}</p>
    </div>
  ) : null;
};

/** The conditions a model is sold in, each with its price and stock, and what is known of the chosen one. */
export const ConditionPicker = ({ units, selected, onSelect }: IConditionPickerProps) => {
  const t = useTranslations('catalog');
  const tProduct = useTranslations('product.units');
  const hasChoice = units.length > 1;
  return (
    <section className="condition-picker" aria-labelledby="condition-picker-title">
      <div className="condition-picker-head">
        <h2 id="condition-picker-title">{hasChoice ? tProduct('others') : t('condition')}</h2>
        {hasChoice ? (
          <span className="condition-options-count">{tProduct('options', { count: units.length })}</span>
        ) : null}
      </div>
      {hasChoice ? (
        <div className="condition-options" role="radiogroup" aria-labelledby="condition-picker-title">
          {units.map((unit) => (
            <label key={unit.id} className={`condition-option${unit.stock <= 0 ? ' is-soldout' : ''}`}>
              <input
                type="radio"
                name="condition-option"
                value={unit.id}
                checked={unit.id === selected.id}
                onChange={() => {
                  onSelect(unit.id);
                }}
              />
              <OptionCard unit={unit} />
            </label>
          ))}
        </div>
      ) : null}
      <Details unit={selected} isOnlyOne={!hasChoice} />
    </section>
  );
};
