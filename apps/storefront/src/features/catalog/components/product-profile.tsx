import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { isEnglish } from '@/i18n/config';
import { itemTypeLabel } from '../utils/condition-label';
import type { ProductUnitView } from '../utils/data';

interface IFactProps {
  readonly label: string;
  readonly children: ReactNode;
  readonly isWide?: boolean;
}

const Fact = ({ label, children, isWide = false }: IFactProps) => (
  <div className={isWide ? 'is-wide' : undefined}>
    <dt>{label}</dt>
    <dd>{children}</dd>
  </div>
);

const SHAPES = {
  box: { d: 'M3.5 8 12 3.5 20.5 8v8L12 20.5 3.5 16zM3.5 8 12 12.5 20.5 8M12 12.5v8', strokeLinejoin: 'round' },
  warning: { d: 'M12 4 21 19H3zM12 10v4M12 16.5h.01', strokeLinejoin: 'round', strokeLinecap: 'round' },
  lens: { d: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4', strokeLinecap: 'round' },
  camera: { d: 'M3.5 7.5h11v9h-11zM14.5 10.5l6-3v9l-6-3', strokeLinejoin: 'round' },
} as const;

interface ICheckProps {
  readonly shape: keyof typeof SHAPES;
  readonly tone?: 'is-pending' | 'is-tip' | 'is-warning' | '';
  readonly children: ReactNode;
}

const Check = ({ shape, tone = '', children }: ICheckProps) => (
  <li className={tone}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path {...SHAPES[shape]} />
    </svg>
    <span>{children}</span>
  </li>
);

/** What comes in the box, what is known to be wrong, and the advice to film the unboxing. */
const Checklist = ({ unit }: { readonly unit: ProductUnitView }) => {
  const t = useTranslations('catalog');
  const { itemType, includedAccessories, missingAccessories, defects } = unit;
  const listOrInspect = (items: readonly string[]): string => items.join(', ') || t('inspectionRequired');
  const hasNoDefects = defects.length === 0 && itemType === 'new';
  return (
    <ul className="product-checklist">
      <Check shape="box" tone={includedAccessories.length > 0 ? '' : 'is-pending'}>
        <small>{t('accessories')}</small>
        <strong>{listOrInspect(includedAccessories)}</strong>
      </Check>
      {missingAccessories.length > 0 ? (
        <Check shape="warning" tone="is-warning">
          <small>{t('missingAccessories')}</small>
          <strong>{missingAccessories.join(', ')}</strong>
        </Check>
      ) : null}
      <Check shape="lens" tone={hasNoDefects ? '' : defects.length > 0 ? 'is-warning' : 'is-pending'}>
        <small>{t('defects')}</small>
        <strong>{hasNoDefects ? t('noDefects') : listOrInspect(defects)}</strong>
      </Check>
      <Check shape="camera" tone="is-tip">
        {t('unboxing')}
      </Check>
    </ul>
  );
};

export const ProductProfile = ({ unit }: { readonly unit: ProductUnitView }) => {
  const t = useTranslations('catalog');
  const locale = isEnglish(useLocale()) ? 'en' : 'vi';
  const { brandName, modelCode, scale, itemType, assemblyState, boxCondition, stock, sku } = unit;
  return (
    <section className="product-story product-profile" aria-labelledby="product-profile-title">
      <h2 id="product-profile-title">{t('details')}</h2>
      <dl className="product-specifications">
        <Fact label={t('brand')}>{brandName}</Fact>
        {modelCode ? <Fact label={t('modelCode')}>{modelCode}</Fact> : null}
        {scale ? <Fact label={t('scale')}>{scale}</Fact> : null}
        <Fact label={t('condition')}>{itemTypeLabel(itemType, locale)}</Fact>
        <Fact label={t('assembly')}>{t(assemblyState)}</Fact>
        {boxCondition ? <Fact label={t('box')}>{boxCondition}</Fact> : null}
        <Fact label={t('availability')}>
          {stock > 0 ? (
            <span className="text-success">{t('availableCount', { count: stock })}</span>
          ) : (
            <span className="text-danger">{t('soldOut')}</span>
          )}
        </Fact>
        <Fact label="SKU" isWide>
          {sku}
        </Fact>
      </dl>
      <Checklist unit={unit} />
    </section>
  );
};
