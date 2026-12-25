'use client';

import { useTranslations } from 'next-intl';
import { type SyntheticEvent, useState } from 'react';
import { Modal } from '@/components/modal';
import { PromoIcon } from '@/components/promo-icon';
import { VoucherTermsList } from '@/features/promotions/components/voucher-terms-list';
import { useShopFormat } from '@/lib/use-shop-format';
import type { VoucherKind, VoucherOption } from '../checkout';
import type { IVoucherReason } from '../use-voucher-reason';

export const VOUCHER_KINDS = ['discount', 'freeship'] as const satisfies readonly VoucherKind[];
export type VoucherChoice = Readonly<Record<VoucherKind, string | null>>;

const MILLION = 1_000_000;
const shortAmount = (amountVnd: number): string =>
  amountVnd >= MILLION ? `${String(amountVnd / MILLION)}TR` : `${String(Math.round(amountVnd / 1000))}K`;

const savingOf = ({ discountVnd, rankDiscountVnd }: VoucherOption): number => discountVnd + rankDiscountVnd;

interface ITicketProps {
  readonly option: VoucherOption;
  readonly reason: IVoucherReason | null;
  readonly isBest: boolean;
  readonly isActive: boolean;
  readonly areTermsOpen: boolean;
  readonly onPick: () => void;
  readonly onToggleTerms: () => void;
}

const Ticket = ({ option, reason, isBest, isActive, areTermsOpen, onPick, onToggleTerms }: ITicketProps) => {
  const t = useTranslations('voucherPicker');
  const tReasons = useTranslations('voucherReasons');
  const { money, locale } = useShopFormat();
  const { code, title, benefitType, minOrderVnd, maxDiscountVnd, discountVnd, rankDiscountVnd } = option;
  const isShipping = benefitType === 'freeship';
  const expiresAt = new Date(option.expiresAt);
  const isThisYear = expiresAt.getFullYear() === new Date().getFullYear();
  const expiry = expiresAt.toLocaleDateString(locale === 'en' ? 'en-GB' : 'vi-VN', {
    ...{ day: '2-digit', month: '2-digit' },
    // A code of another year shows it, so that "20/10" is not read as this one.
    ...(!isThisYear && { year: 'numeric' }),
  });

  return (
    <>
      <div className="pick-row">
        <button
          type="button"
          disabled={reason !== null}
          aria-pressed={isActive}
          className={`pick-ticket is-${benefitType}${isActive ? ' is-active' : ''}${reason ? ' is-off' : ''}`}
          onClick={onPick}
        >
          <span className="pick-stub">
            <PromoIcon name={isShipping ? 'truck' : 'percent'} size={16} />
            <strong>
              {isShipping ? shortAmount(option.maxShippingVnd ?? 0) : `${String(option.discountPercent)}%`}
            </strong>
          </span>
          <span className="pick-body">
            <span className="pick-title">
              {title}
              {isBest && !reason && <em>{t('best')}</em>}
            </span>
            <small>
              {minOrderVnd > 0 ? t('minOrder', { amount: money(minOrderVnd) }) : t('noMinimum')}
              {!isShipping && maxDiscountVnd ? ` · ${t('cap', { amount: money(maxDiscountVnd) })}` : ''}
            </small>
            {reason ? (
              <i>{reason.text}</i>
            ) : (
              <b>
                {t('saves', { amount: money(discountVnd) })}
                {rankDiscountVnd > 0 && ` · ${t('withRank', { amount: money(rankDiscountVnd) })}`}
              </b>
            )}
            {!reason && option.rankRefusal && <small className="pick-rank-note">{tReasons('rank')}</small>}
            <small className="pick-expiry">
              {code} · {t('expires', { date: expiry })}
            </small>
          </span>
          <span className="pick-radio" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="pick-terms-toggle"
          aria-expanded={areTermsOpen}
          aria-label={`${t('terms')}: ${code}`}
          onClick={onToggleTerms}
        >
          {t('terms')}
          <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
            <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>
      </div>
      {areTermsOpen && (
        <div className="pick-terms">
          <VoucherTermsList terms={option} reason={reason?.text ?? null} failing={reason?.term ?? null} />
        </div>
      )}
    </>
  );
};

export interface IVoucherPickerIslandProps {
  readonly initialTab: VoucherKind;
  readonly options: readonly VoucherOption[];
  readonly best: VoucherChoice;
  readonly selected: VoucherChoice;
  readonly reasonOf: (option: VoucherOption) => IVoucherReason | null;
  readonly onClose: () => void;
  readonly onConfirm: (choice: VoucherChoice) => void;
  /** Finds a typed code; `null` when it does not fit. */
  readonly onLookup: (code: string) => Promise<Pick<VoucherOption, 'code' | 'benefitType'> | null>;
}

/**
 * A code to type, or one to pick for each kind. Those that fit come first with what they save; the others follow with
 * the reason. Nothing changes in the bag before the customer confirms.
 */
export const VoucherPickerIsland = ({
  initialTab,
  options,
  best,
  selected,
  reasonOf,
  onClose,
  onConfirm,
  onLookup,
}: IVoucherPickerIslandProps) => {
  const t = useTranslations('voucherPicker');
  const { money } = useShopFormat();
  const [tab, setTab] = useState(initialTab);
  // Until the customer picks, the bag may still find a better code.
  const [picked, setPicked] = useState<VoucherChoice | null>(null);
  const choice = picked ?? selected;
  const [code, setCode] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [openTerms, setOpenTerms] = useState<string | null>(null);

  const list = options
    .filter(({ benefitType }) => benefitType === tab)
    .map((option) => ({ option, reason: reasonOf(option) }))
    .sort(
      (one, other) =>
        Number(one.reason !== null) - Number(other.reason !== null) || savingOf(other.option) - savingOf(one.option),
    );
  const firstUnusable = list.find(({ reason }) => reason !== null)?.option;
  const savedVnd = options
    .filter(({ code: known, benefitType }) => known === choice[benefitType])
    .reduce((sum, option) => sum + savingOf(option), 0);

  const lookUp = async (event: SyntheticEvent): Promise<void> => {
    event.preventDefault();
    if (!code.trim()) return;
    setIsBusy(true);
    const found = await onLookup(code.trim().toUpperCase());
    setIsBusy(false);
    if (!found) return;
    setTab(found.benefitType);
    setPicked({ ...choice, [found.benefitType]: found.code });
    setCode('');
  };

  return (
    <Modal
      variant="sheet"
      title={t('title')}
      onClose={onClose}
      footer={
        <div className="picker-footer">
          <span>
            {savedVnd > 0 ? (
              <>
                {t('youSave')} <strong>{money(savedVnd)}</strong>
              </>
            ) : (
              t('noneSelected')
            )}
          </span>
          <button
            type="button"
            className="picker-confirm"
            disabled={isBusy}
            onClick={() => {
              onConfirm(choice);
            }}
          >
            {t('confirm')}
          </button>
        </div>
      }
    >
      <form
        className="picker-code"
        onSubmit={(event) => {
          void lookUp(event);
        }}
      >
        <PromoIcon name="ticket" size={18} />
        <input
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
          }}
          placeholder={t('codePlaceholder')}
          aria-label={t('codePlaceholder')}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
        />
        <button type="submit" disabled={isBusy || !code.trim()}>
          {t('apply')}
        </button>
      </form>

      <div className="picker-tabs" role="tablist">
        {VOUCHER_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            role="tab"
            aria-selected={tab === kind}
            className={tab === kind ? 'is-active' : ''}
            onClick={() => {
              setTab(kind);
            }}
          >
            {t(kind === 'discount' ? 'shopVoucher' : 'shipVoucher')}
            <span>{options.filter((option) => option.benefitType === kind && reasonOf(option) === null).length}</span>
          </button>
        ))}
      </div>

      {list.length === 0 && <p className="picker-empty">{t('empty')}</p>}
      <ul className="picker-list">
        {list.map(({ option, reason }) => {
          const isOpen = openTerms === option.code;
          const isActive = choice[tab] === option.code;
          return (
            <li key={option.code} className={`pick-item${isOpen ? ' is-open' : ''}`}>
              {option === firstUnusable && <p className="picker-divider">{t('unusable')}</p>}
              <Ticket
                option={option}
                reason={reason}
                isBest={best[tab] === option.code}
                isActive={isActive}
                areTermsOpen={isOpen}
                onPick={() => {
                  setPicked({ ...choice, [tab]: isActive ? null : option.code });
                }}
                onToggleTerms={() => {
                  setOpenTerms(isOpen ? null : option.code);
                }}
              />
            </li>
          );
        })}
      </ul>
    </Modal>
  );
};
