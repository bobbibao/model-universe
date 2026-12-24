'use client';

import { Image } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useShopFormat } from '@/lib/use-shop-format';
import type { ReturnCase } from '../return';

export interface IReturnOfferProps {
  readonly terms: NonNullable<ReturnCase['resolutionTerms']>;
  readonly version: number;
}

/** What the shop offers: money back, a repair or another model with its exact condition. */
export const ReturnOffer = ({ terms: { outcome, details, refundVnd, replacement }, version }: IReturnOfferProps) => {
  const t = useTranslations('returns');
  const conditions = useTranslations('conditions');
  const { money } = useShopFormat();
  const labelOf = (key: string): string => (conditions.has(key) ? conditions(key) : key);

  return (
    <div className="space-y-2 rounded-card bg-paper p-4 text-sm leading-6 text-ink">
      <p className="text-muted">{t('version', { version })}</p>
      <p className="font-semibold">
        {t(`outcomes.${outcome}`)}
        {refundVnd > 0 ? <span className="tabular-nums"> · {money(refundVnd)}</span> : null}
      </p>
      <p className="wrap-anywhere whitespace-pre-line">{details}</p>
      {replacement ? (
        <div className="flex gap-3 border-t border-ivory-line pt-3">
          <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-control border border-ivory-line bg-surface">
            <Image src={replacement.imageUrl} alt="" fit="contain" isFill sizes="64px" className="p-1" />
          </span>
          <div className="min-w-0">
            <p className="font-medium wrap-anywhere">
              {replacement.name} × {replacement.quantity}
            </p>
            <p className="text-muted">
              {[replacement.scale, labelOf(replacement.condition), labelOf(replacement.assemblyState)]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {replacement.boxCondition ? <p>{t('box', { text: replacement.boxCondition })}</p> : null}
            {replacement.includedAccessories.length > 0 ? (
              <p>{t('accessories', { text: replacement.includedAccessories.join(', ') })}</p>
            ) : null}
            {replacement.defects.length > 0 ? <p>{t('defects', { text: replacement.defects.join(', ') })}</p> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
};
