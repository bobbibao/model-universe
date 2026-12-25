'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { Drop, Promotions, Voucher } from '../promotions';
import { VoucherTicketIsland } from './voucher-ticket.island';

const FILTERS = ['all', 'discount', 'freeship'] as const;

export interface IVoucherListIslandProps extends Pick<Promotions, 'standing' | 'drops'> {
  readonly savedCodeOf: (voucher: Voucher) => string | undefined;
  readonly isBusy: boolean;
  readonly onSave: (drop: Drop) => void;
}

export const VoucherListIsland = ({ standing, drops, savedCodeOf, isBusy, onSave }: IVoucherListIslandProps) => {
  const t = useTranslations('promotions');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const shown = [...standing, ...drops].filter(({ benefitType }) => filter === 'all' || benefitType === filter);

  return (
    <section id="vouchers" className="promo-section">
      <header className="promo-section-head">
        <div>
          <h2>{t('dropsTitle')}</h2>
          <p>{t('dropsText')}</p>
        </div>
        <div className="promo-segments" role="tablist">
          {FILTERS.map((kind) => (
            <button
              key={kind}
              type="button"
              role="tab"
              aria-selected={filter === kind}
              className={filter === kind ? 'is-active' : ''}
              onClick={() => {
                setFilter(kind);
              }}
            >
              {t(`filter.${kind}`)}
            </button>
          ))}
        </div>
      </header>
      {shown.length > 0 ? (
        <div className="voucher-grid">
          {shown.map((voucher) => (
            <div key={voucher.id} className="promo-reveal">
              <VoucherTicketIsland voucher={voucher} savedCode={savedCodeOf(voucher)} isBusy={isBusy} onSave={onSave} />
            </div>
          ))}
        </div>
      ) : (
        <p className="promo-empty">{t('noDrops')}</p>
      )}
    </section>
  );
};
