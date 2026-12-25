'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { PromoIcon } from '@/components/promo-icon';
import { useToast } from '@/components/toast';
import { useAccountProblem } from '@/features/account/use-account-problem';
import type { IBagItem } from '@/features/bag/bag';
import { useShopFormat } from '@/lib/use-shop-format';
import { answerOf, visitorApi } from '@/lib/visitor-api';
import { tierOfBenefit, type VoucherKind, type VoucherOption } from '../checkout';
import type { IChosenCodes, PricedBag } from '../use-priced-bag';
import { useVoucherReason } from '../use-voucher-reason';
import { VOUCHER_KINDS, VoucherPickerIsland } from './voucher-picker.island';

const HUNDRED = 100;
const NOTHING: readonly never[] = [];

export interface IVoucherSectionIslandProps {
  readonly items: readonly IBagItem[];
  readonly bag: PricedBag;
  readonly codes: IChosenCodes;
  readonly onChange: (codes: IChosenCodes) => void;
}

/**
 * One row for each kind of voucher with what it saves, which opens the picker, then the benefit of the member's tier.
 * The shop applies the best code of each kind until the customer chooses.
 */
export const VoucherSectionIsland = ({ items, bag, codes, onChange }: IVoucherSectionIslandProps) => {
  const t = useTranslations('voucherPicker');
  const tReasons = useTranslations('voucherReasons');
  const tTiers = useTranslations('tiers');
  const { money, locale } = useShopFormat();
  const { notify } = useToast();
  const problemText = useAccountProblem();
  const [open, setOpen] = useState<VoucherKind | null>(null);
  const { quote, vouchers, shippingFeeVnd } = bag;
  const options = vouchers?.options ?? NOTHING;
  const reasonOf = useVoucherReason({
    lines: quote?.lines ?? NOTHING,
    unpricedProductIds: vouchers?.unpricedProductIds ?? NOTHING,
  });
  const chosen = { discount: bag.couponCode, freeship: bag.freeshipCode };
  const savings = { discount: quote?.voucherDiscountVnd ?? 0, freeship: quote?.shippingDiscountVnd ?? 0 };

  const lookUp = async (code: string): Promise<VoucherOption | null> => {
    try {
      const body = { items: [...items], codes: [code], shippingFeeVnd };
      const answer = await answerOf(visitorApi().POST('/api/v1/vouchers/evaluate', { body }));
      const option = answer.options.find((candidate) => candidate.code.toUpperCase() === code);
      const refusal = option ? reasonOf(option)?.text : tReasons('COUPON_NOT_FOUND');
      if (refusal !== undefined) notify({ tone: 'danger', title: refusal });
      if (!option) return null;
      onChange({ ...codes, typed: [...new Set([...codes.typed, option.code])] });
      return refusal === undefined ? option : null;
    } catch (error) {
      notify({ tone: 'danger', title: problemText(error) });
      return null;
    }
  };

  const valueOf = (kind: VoucherKind) => {
    const code = chosen[kind];
    if (code !== null && savings[kind] > 0) return <span className="voucher-row-value">-{money(savings[kind])}</span>;
    if (code !== null) return <span className="voucher-row-empty">{code}</span>;
    const count = options.filter((option) => option.benefitType === kind && reasonOf(option) === null).length;
    if (count > 0) return <span className="voucher-row-hint">{t('available', { count })}</span>;
    const isWithoutFee = kind === 'freeship' && shippingFeeVnd === 0;
    return <span className="voucher-row-empty">{t(isWithoutFee ? 'needAddress' : 'choose')}</span>;
  };

  const rank = quote?.rank;
  const rankVnd = quote?.rankDiscountVnd ?? 0;
  return (
    <section className="voucher-section" aria-label={t('title')}>
      {VOUCHER_KINDS.map((kind) => (
        <button
          key={kind}
          type="button"
          className={`voucher-row is-${kind}`}
          onClick={() => {
            setOpen(kind);
          }}
          title={chosen[kind] ?? undefined}
        >
          <span className="voucher-row-icon">
            <PromoIcon name={kind === 'discount' ? 'ticket' : 'truck'} size={15} />
          </span>
          <span className="voucher-row-label">{t(kind === 'discount' ? 'shopVoucher' : 'shipVoucher')}</span>
          {valueOf(kind)}
          <svg viewBox="0 0 24 24" className="voucher-row-chevron" aria-hidden="true">
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>
      ))}
      {rank && (
        <div className={`voucher-row is-points${rankVnd > 0 ? ' is-on' : ''}`}>
          <span className="voucher-row-icon">
            <PromoIcon name="crown" size={15} />
          </span>
          <span className="voucher-row-label">
            {t('rankShort', {
              tier: tTiers(tierOfBenefit(rank.code)),
              percent: (rank.bps / HUNDRED).toLocaleString(locale === 'en' ? 'en-GB' : 'vi-VN'),
            })}
          </span>
          {rankVnd > 0 ? (
            <span className="voucher-row-value">-{money(rankVnd)}</span>
          ) : (
            <span className="voucher-row-empty">{t(chosen.discount === null ? 'rankWithCode' : 'rankOff')}</span>
          )}
          {rankVnd === 0 && chosen.discount !== null && quote.rankRefusal && (
            <small className="voucher-row-note">{tReasons('rank')}</small>
          )}
        </div>
      )}
      {open && (
        <VoucherPickerIsland
          initialTab={open}
          options={options}
          best={{ discount: vouchers?.bestCode ?? null, freeship: vouchers?.bestFreeshipCode ?? null }}
          selected={chosen}
          reasonOf={reasonOf}
          onClose={() => {
            setOpen(null);
          }}
          onLookup={lookUp}
          onConfirm={({ discount, freeship }) => {
            onChange({ ...codes, coupon: discount, freeship });
            setOpen(null);
          }}
        />
      )}
    </section>
  );
};
