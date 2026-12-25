'use client';

import { SHOP_TIME_ZONE, useCountdown } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { PromoIcon } from '@/components/promo-icon';
import { useToast } from '@/components/toast';
import { useRouter } from '@/i18n/navigation';
import { useShopFormat } from '@/lib/use-shop-format';
import { VoucherTermsModal } from '../components/voucher-terms';
import { type Drop, isDrop, takenPercent, type Voucher } from '../promotions';

const HOT_PERCENT = 70;
const COPIED_FOR_MS = 2000;
const MILLION = 1_000_000;

/** 30.000 ₫ is `30K` and 2.000.000 ₫ is `2TR` on the stub. */
const shortAmount = (amountVnd: number): string =>
  amountVnd >= MILLION ? `${String(amountVnd / MILLION)}TR` : `${String(Math.round(amountVnd / 1000))}K`;

const stubValue = ({ benefitType, maxShippingVnd, fixedAmountVnd, discountPercent }: Voucher): string => {
  if (benefitType === 'freeship') return shortAmount(maxShippingVnd ?? 0);
  return fixedAmountVnd > 0 ? shortAmount(fixedAmountVnd) : `${String(discountPercent)}%`;
};

const yearOf = (at: Date): string => at.toLocaleDateString('en-GB', { year: 'numeric', timeZone: SHOP_TIME_ZONE });

/** Another year than this one is told, so that nobody reads 20/10 as today. */
const expiryDate = (expiresAt: string, isInEnglish: boolean): string => {
  const at = new Date(expiresAt);
  return at.toLocaleDateString(isInEnglish ? 'en-GB' : 'vi-VN', {
    day: '2-digit',
    month: '2-digit',
    ...(yearOf(at) !== yearOf(new Date()) && { year: 'numeric' }),
    timeZone: SHOP_TIME_ZONE,
  });
};

const CopyCode = ({ code, isSaved }: { readonly code: string; readonly isSaved: boolean }) => {
  const t = useTranslations('promotions');
  const { notify } = useToast();
  const router = useRouter();
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    if (!isCopied) return undefined;
    const timer = setTimeout(() => {
      setIsCopied(false);
    }, COPIED_FOR_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [isCopied]);

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(code);
      setIsCopied(true);
      const useNow = (): void => {
        router.push('/cart');
      };
      notify({ tone: 'success', title: t('copied', { code }), action: { label: t('useNow'), onClick: useNow } });
    } catch {
      // Without a clipboard the code itself is shown, to copy it by hand.
      notify({ title: code });
    }
  };

  return (
    <button type="button" className="is-ghost" onClick={() => void copy()} title={code}>
      <PromoIcon name={isCopied || isSaved ? 'check' : 'ticket'} size={15} />
      {isCopied ? t('copiedShort') : t(isSaved ? 'saved' : 'copy')}
    </button>
  );
};

export interface IVoucherTicketIslandProps {
  readonly voucher: Voucher;
  /** The code of a voucher this member saved. */
  readonly savedCode: string | undefined;
  readonly isBusy: boolean;
  readonly onSave: (drop: Drop) => void;
}

/** One voucher: what it gives on the stub, its main conditions, and the way to save it or to copy its code. */
export const VoucherTicketIsland = ({ voucher, savedCode, isBusy, onSave }: IVoucherTicketIslandProps) => {
  const t = useTranslations('promotions');
  const tTiers = useTranslations('tiers');
  const { locale, money } = useShopFormat();
  const [isOpen, setIsOpen] = useState(false);
  const opensIn = useCountdown(voucher.startsAt);
  const { title, maxDiscountVnd, minOrderVnd, minTier } = voucher;
  const isShipping = voucher.benefitType === 'freeship';
  const isSaved = savedCode !== undefined;
  const drop = isDrop(voucher) ? voucher : null;
  const code = savedCode ?? (isDrop(voucher) ? null : voucher.code);
  const percentTaken = drop && opensIn === null ? takenPercent(drop) : null;

  const action = () => {
    if (code !== null) return <CopyCode code={code} isSaved={isSaved} />;
    if (opensIn !== null)
      return (
        <span className="voucher-soon">
          <small>{t('opensIn')}</small>
          <b>{opensIn.clock}</b>
        </span>
      );
    if (drop?.remaining === 0) return <span className="voucher-soldout">{t('soldOut')}</span>;
    return drop ? (
      <button
        type="button"
        disabled={isBusy}
        onClick={() => {
          onSave(drop);
        }}
      >
        {t('save')}
      </button>
    ) : null;
  };

  return (
    <article
      className={`voucher-ticket${isShipping ? ' is-ship' : ''}${isSaved ? ' is-claimed' : ''}${opensIn ? ' is-upcoming' : ''}`}
    >
      <div className="voucher-stub">
        <PromoIcon name={isShipping ? 'truck' : 'percent'} size={18} />
        <strong>{stubValue(voucher)}</strong>
        <small>{t(isShipping ? 'freeship' : 'discount')}</small>
      </div>
      <div className="voucher-body">
        <p className="voucher-title">
          {title}
          {minTier === null ? null : <span className="voucher-tier">{tTiers(minTier)}+</span>}
        </p>
        <p className="voucher-terms">
          {minOrderVnd > 0 ? t('minOrder', { amount: money(minOrderVnd) }) : t('noMinimum')}
          {!isShipping && maxDiscountVnd ? ` · ${t('cap', { amount: money(maxDiscountVnd) })}` : ''}
        </p>
        {percentTaken === null ? null : (
          <span className="voucher-meter" aria-label={t('used', { percent: percentTaken })}>
            <i style={{ width: `${String(percentTaken)}%` }} />
          </span>
        )}
        <p className="voucher-foot">
          {percentTaken === null ? null : (
            <span className={percentTaken >= HOT_PERCENT ? 'is-hot' : ''}>{t('used', { percent: percentTaken })}</span>
          )}
          <span>{t('expires', { date: expiryDate(voucher.expiresAt, locale === 'en') })}</span>
          <button
            type="button"
            className="voucher-terms-link"
            onClick={() => {
              setIsOpen(true);
            }}
          >
            {t('terms')}
          </button>
        </p>
      </div>
      <div className="voucher-action">{action()}</div>
      {isOpen ? (
        <VoucherTermsModal
          title={title}
          code={code}
          terms={voucher}
          onClose={() => {
            setIsOpen(false);
          }}
        />
      ) : null}
    </article>
  );
};
