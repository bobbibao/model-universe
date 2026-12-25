'use client';

import { useTranslations } from 'next-intl';
import { ProductImage } from '@/components/product-image';
import { useShopFormat } from '@/lib/use-shop-format';
import type { ReturnCase } from '../utils/return';

type Terms = NonNullable<ReturnCase['resolutionTerms']>;
type ReplacementTerms = NonNullable<Terms['replacement']>;

const CONDITIONS: Readonly<Record<string, string>> = { new: 'New', preowned: '2hand' };

/** The other model a customer gets, with its exact condition. */
const Replacement = ({ replacement }: { readonly replacement: ReplacementTerms }) => {
  const t = useTranslations('catalog');
  const { name, sku, quantity, scale, condition, assemblyState, includedAccessories, defects, imageUrl } = replacement;
  const listOf = (words: readonly string[]): string => words.join(', ') || '—';
  return (
    <div className="mt-4 flex gap-3">
      <div className="relative h-20 w-20 shrink-0">
        <ProductImage src={imageUrl} alt={name} sizes="80px" />
      </div>
      <div>
        <p className="mu-note">
          {name} · {sku} · {quantity} · {scale} · {CONDITIONS[condition] ?? condition}
        </p>
        <p className="mu-note">
          {t('assembly')}: {t.has(assemblyState) ? t(assemblyState) : assemblyState}
        </p>
        <p className="mu-note">
          {t('accessories')}: {listOf(includedAccessories)}
        </p>
        <p className="mu-note">
          {t('defects')}: {listOf(defects)}
        </p>
      </div>
    </div>
  );
};

export interface IReturnTermsProps {
  readonly terms: Terms;
  readonly version: number;
}

/** What the shop offers: money back, a repair or another model. */
export const ReturnTerms = ({ terms, version }: IReturnTermsProps) => {
  const t = useTranslations('supportResolution');
  const { money } = useShopFormat();
  const { outcome, details, refundVnd, replacement } = terms;
  return (
    <div className="mu-panel p-4">
      <p className="mu-eyebrow">{t('version', { version })}</p>
      <h4 className="mt-2 font-bold">{t(`outcomes.${outcome}`)}</h4>
      <p className="mt-2 whitespace-pre-line">{details}</p>
      {refundVnd > 0 && <p className="mt-3 font-bold">{money(refundVnd)}</p>}
      {replacement && <Replacement replacement={replacement} />}
    </div>
  );
};
