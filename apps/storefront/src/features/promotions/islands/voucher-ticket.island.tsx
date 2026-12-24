'use client';

import { Badge, Button, cn, Icon, Modal, useCountdown } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useCopy } from '@/lib/use-copy';
import { useShopFormat } from '@/lib/use-shop-format';
import { VoucherTerms } from '../components/voucher-terms';
import { type Drop, isDrop, takenPercent, type Voucher } from '../promotions';

const HOT_PERCENT = 70;

export interface IVoucherTicketIslandProps {
  readonly voucher: Voucher;
  /** The code of a voucher this member saved. */
  readonly savedCode: string | undefined;
  readonly isBusy: boolean;
  readonly onSave: (drop: Drop) => void;
}

/** One voucher: what it gives, its main conditions, and the way to save it or to copy its code. */
export const VoucherTicketIsland = ({ voucher, savedCode, isBusy, onSave }: IVoucherTicketIslandProps) => {
  const t = useTranslations('promotions');
  const tTiers = useTranslations('tiers');
  const { money, date } = useShopFormat();
  const copy = useCopy();
  const [isOpen, setIsOpen] = useState(false);
  const opensIn = useCountdown(voucher.startsAt);
  const { title, benefitType, discountPercent, fixedAmountVnd, maxDiscountVnd, maxShippingVnd, minOrderVnd } = voucher;
  const isShipping = benefitType === 'freeship';
  const drop = isDrop(voucher) ? voucher : null;
  const code = savedCode ?? (isDrop(voucher) ? null : voucher.code);
  const percentTaken = drop && opensIn === null ? takenPercent(drop) : null;

  const value = (): string => {
    if (isShipping) return money(maxShippingVnd ?? 0);
    return fixedAmountVnd > 0 ? money(fixedAmountVnd) : `${String(discountPercent)}%`;
  };

  const action = () => {
    if (code !== null)
      return (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => {
            copy(code, t('copied', { code }), t('copyFailed'));
          }}
        >
          <Icon name="copy" size={15} />
          {t('copy')}
        </Button>
      );
    if (opensIn !== null)
      return (
        <p className="text-sm text-muted">
          {t('opensIn')}{' '}
          <strong className="font-semibold text-ink tabular-nums">
            {opensIn.days > 0 ? t('daysAndClock', { days: opensIn.days, clock: opensIn.clock }) : opensIn.clock}
          </strong>
        </p>
      );
    if (drop?.remaining === 0) return <p className="text-sm font-semibold text-muted">{t('soldOut')}</p>;
    return drop ? (
      <Button
        type="button"
        size="sm"
        disabled={isBusy}
        aria-label={t('saveNamed', { title })}
        onClick={() => {
          onSave(drop);
        }}
      >
        {t('save')}
      </Button>
    ) : null;
  };

  return (
    <article className="flex h-full overflow-hidden rounded-panel border border-ivory-line bg-surface shadow-mu-sm">
      <div
        className={cn(
          'flex w-28 shrink-0 flex-col items-center justify-center gap-1 border-r border-dashed border-ivory-line p-3 text-center',
          isShipping ? 'bg-brand-soft/70 text-brand' : 'bg-paper text-navy-950',
        )}
      >
        <Icon name={isShipping ? 'truck' : 'percent'} size={18} />
        <span className="text-xs">{t(isShipping ? 'freeship' : 'discount')}</span>
        <strong className="text-lg leading-tight font-semibold">{value()}</strong>
      </div>
      <div className="flex min-w-0 grow flex-col gap-1.5 p-4 text-sm">
        <h3 className="font-semibold wrap-anywhere text-navy-950">
          {title}
          {voucher.minTier === null ? null : (
            <Badge tone="gold" appearance="soft" size="sm" className="ml-2">
              {tTiers(voucher.minTier)}+
            </Badge>
          )}
        </h3>
        {code === null ? null : <p className="font-mono font-semibold wrap-anywhere text-ink">{code}</p>}
        <p className="text-muted">
          {minOrderVnd > 0 ? t('minOrder', { amount: money(minOrderVnd) }) : t('noMinimum')}
          {!isShipping && maxDiscountVnd !== null ? ` · ${t('cap', { amount: money(maxDiscountVnd) })}` : null}
        </p>
        <p className="text-muted">
          {t('expires', { date: date(voucher.expiresAt) })}
          {percentTaken === null ? null : (
            <span className={percentTaken >= HOT_PERCENT ? 'font-semibold text-sale' : undefined}>
              {` · ${t('used', { percent: percentTaken })}`}
            </span>
          )}
        </p>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
          {action()}
          <button
            type="button"
            aria-label={t('termsNamed', { title })}
            onClick={() => {
              setIsOpen(true);
            }}
            className="min-h-11 cursor-pointer px-1 font-medium text-brand hover:underline"
          >
            {t('terms')}
          </button>
        </div>
      </div>
      <Modal isOpen={isOpen} onOpenChange={setIsOpen} title={title} closeLabel={t('close')} variant="sheet">
        <VoucherTerms voucher={voucher} />
      </Modal>
    </article>
  );
};
