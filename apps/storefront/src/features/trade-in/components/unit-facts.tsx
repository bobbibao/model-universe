'use client';

import { useTranslations } from 'next-intl';
import type { Buyback, Pawn } from '../trade-in';

export interface IUnitFactsProps {
  readonly request: Pick<Buyback | Pawn, 'asset' | 'conditionCase' | 'referenceCondition'>;
}

/** What the customer said about their unit. */
export const UnitFacts = ({ request: { asset, conditionCase, referenceCondition } }: IUnitFactsProps) => {
  const t = useTranslations('tradeIn');
  const conditions = [...(conditionCase?.labels ?? []), conditionCase?.otherCondition].filter(Boolean).join('; ');
  const rows = [
    ['modelCode', asset.modelCode],
    ['itemType', t(`itemTypes.${referenceCondition}`)],
    ['condition', conditions || asset.defects],
    ['box', asset.boxCondition],
    ['accessories', asset.accessories],
    ['history', asset.repairHistory],
  ] as const;

  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {rows
        .filter(([, value]) => value !== '')
        .map(([key, value]) => (
          <div key={key} className="min-w-0">
            <dt className="text-muted">{t(`facts.${key}`)}</dt>
            <dd className="leading-6 wrap-anywhere text-ink">{value}</dd>
          </div>
        ))}
    </dl>
  );
};
