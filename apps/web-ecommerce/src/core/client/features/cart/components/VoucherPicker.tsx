'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Modal from '@/components/Modal/Modal';
import PromoIcon from '@/components/PromoIcon';
import { formatVND } from '@/shared/server/utils/utils';
import type { CouponPreview } from '@/shared/types/order';
import type { VoucherTerms } from '@/shared/voucher-terms';
import { VoucherTermsList } from '../../promotions/VoucherTerms';

export interface VoucherOption {
  code: string;
  title: string;
  benefitType: 'discount' | 'freeship';
  discountPercent: number;
  maxDiscountVnd: number | null;
  maxShippingVnd: number | null;
  minOrderVnd: number;
  expiresAt: string;
  discountVnd: number;
  // v6.2: the code's state and the rank benefit it carries on this cart (0 when the second profit check refuses it).
  status?: 'VOUCHER_INVALID' | 'VOUCHER_ONLY_VALID' | 'STACK_VALID' | null;
  rankDiscountVnd?: number;
  rankReason?: string | null;
  eligible: boolean;
  reason: string | null;
  // The line of the terms the cart fails (VoucherService.reasonTerm).
  reasonTerm?: string | null;
  // Every condition of the code ("Chi tiết"), opened from the ticket.
  terms?: VoucherTerms;
}
export interface MonthlyOffer {
  available: boolean;
  code: string | null;
  discountPercent: number;
}
type Kind = 'discount' | 'freeship';

const short = (vnd: number) => (vnd >= 1_000_000 ? `${vnd / 1_000_000}TR` : `${Math.round(vnd / 1000)}K`);

// The voucher picker: type a code, or pick one per tab (shop vouchers, shipping vouchers). Usable vouchers come first
// with what each saves on this cart and the best one marked; unusable ones follow, greyed, with the reason. The choice
// is staged and only applied with "Đồng ý", so browsing never changes the cart.
export default function VoucherPicker({
  open,
  initialTab,
  options,
  best,
  monthly,
  selected,
  onClose,
  onConfirm,
  onLookup,
  onClaimMonthly,
}: {
  open: boolean;
  initialTab: Kind;
  options: VoucherOption[];
  best: Record<Kind, string | null>;
  monthly: MonthlyOffer | null;
  selected: Record<Kind, string | null>;
  onClose: () => void;
  onConfirm: (choice: Record<Kind, string | null>) => Promise<void>;
  onLookup: (code: string) => Promise<CouponPreview | null>;
  onClaimMonthly: () => Promise<void>;
}) {
  const t = useTranslations('voucherPicker'),
    locale = useLocale();
  const money = (value: number) => formatVND(value, locale);
  const [tab, setTab] = useState<Kind>(initialTab);
  const [choice, setChoice] = useState(selected);
  const [touched, setTouched] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [termsOpen, setTermsOpen] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setTermsOpen(null);
    setTab(initialTab);
    setChoice(selected);
    setTouched(false);
    setCode('');
    // Reset only when the picker opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  // A code applied while the picker is open (the monthly member code once claimed) shows as chosen until the customer
  // picks for themselves.
  useEffect(() => {
    if (open && !touched) setChoice(selected);
  }, [open, touched, selected.discount, selected.freeship]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = options
    .filter((option) => option.benefitType === tab)
    .sort(
      (a, b) =>
        Number(b.eligible) - Number(a.eligible) ||
        b.discountVnd + (b.rankDiscountVnd ?? 0) - (a.discountVnd + (a.rankDiscountVnd ?? 0)),
    );
  const saving = (['discount', 'freeship'] as Kind[]).reduce((sum, kind) => {
    const option = options.find((item) => item.code === choice[kind]);
    return sum + (option ? option.discountVnd + (option.rankDiscountVnd ?? 0) : 0);
  }, 0);
  const lookup = async (event: FormEvent) => {
    event.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    const value = await onLookup(code.trim().toUpperCase());
    setBusy(false);
    if (value) {
      const kind: Kind = value.benefitType === 'freeship' ? 'freeship' : 'discount';
      setTab(kind);
      setChoice((current) => ({ ...current, [kind]: value.code }));
      setTouched(true);
      setCode('');
    }
  };

  return (
    <Modal
      open={open}
      variant="sheet"
      title={t('title')}
      onClose={onClose}
      footer={
        <div className="picker-footer">
          <span>
            {saving > 0 ? (
              <>
                {t('youSave')} <strong>{money(saving)}</strong>
              </>
            ) : (
              t('noneSelected')
            )}
          </span>
          <button
            type="button"
            className="picker-confirm"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm(choice);
              } finally {
                setBusy(false);
              }
            }}
          >
            {t('confirm')}
          </button>
        </div>
      }
    >
      <form className="picker-code" onSubmit={(event) => void lookup(event)}>
        <PromoIcon name="ticket" size={18} />
        <input
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder={t('codePlaceholder')}
          aria-label={t('codePlaceholder')}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
        />
        <button type="submit" disabled={busy || !code.trim()}>
          {t('apply')}
        </button>
      </form>

      {monthly?.available && (
        <div className="picker-monthly">
          <span className="picker-monthly-icon">
            <PromoIcon name="crown" size={18} />
          </span>
          <span>
            <strong>{t('monthlyTitle', { percent: monthly.discountPercent })}</strong>
            <small>{t('monthlyText')}</small>
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onClaimMonthly();
              } catch {
                // The API reports the failure; keep the picker open without an unhandled promise rejection.
              } finally {
                setBusy(false);
              }
            }}
          >
            {t('claim')}
          </button>
        </div>
      )}

      <div className="picker-tabs" role="tablist">
        {(['discount', 'freeship'] as Kind[]).map((kind) => (
          <button
            key={kind}
            type="button"
            role="tab"
            aria-selected={tab === kind}
            className={tab === kind ? 'is-active' : ''}
            onClick={() => setTab(kind)}
          >
            {t(kind === 'discount' ? 'shopVoucher' : 'shipVoucher')}
            <span>{options.filter((option) => option.benefitType === kind && option.eligible).length}</span>
          </button>
        ))}
      </div>

      {list.length === 0 && <p className="picker-empty">{t('empty')}</p>}
      <ul className="picker-list">
        {list.map((option, index) => {
          const active = choice[tab] === option.code;
          const firstUnusable = !option.eligible && (index === 0 || list[index - 1].eligible);
          const value =
            option.benefitType === 'freeship' ? short(option.maxShippingVnd ?? 0) : `${option.discountPercent}%`;
          return (
            <li key={option.code} className={`pick-item${option.terms && termsOpen === option.code ? ' is-open' : ''}`}>
              {firstUnusable && <p className="picker-divider">{t('unusable')}</p>}
              <div className="pick-row">
                <button
                  type="button"
                  disabled={!option.eligible}
                  aria-pressed={active}
                  className={`pick-ticket is-${option.benefitType}${active ? ' is-active' : ''}${option.eligible ? '' : ' is-off'}`}
                  onClick={() => {
                    setTouched(true);
                    setChoice((current) => ({ ...current, [tab]: active ? null : option.code }));
                  }}
                >
                  <span className="pick-stub">
                    <PromoIcon name={option.benefitType === 'freeship' ? 'truck' : 'percent'} size={16} />
                    <strong>{value}</strong>
                  </span>
                  <span className="pick-body">
                    <span className="pick-title">
                      {option.title}
                      {best[tab] === option.code && option.eligible && <em>{t('best')}</em>}
                    </span>
                    <small>
                      {option.minOrderVnd > 0 ? t('minOrder', { amount: money(option.minOrderVnd) }) : t('noMinimum')}
                      {option.benefitType === 'discount' && option.maxDiscountVnd
                        ? ` · ${t('cap', { amount: money(option.maxDiscountVnd) })}`
                        : ''}
                    </small>
                    {option.eligible ? (
                      <b>
                        {t('saves', { amount: money(option.discountVnd) })}
                        {(option.rankDiscountVnd ?? 0) > 0 &&
                          ` · ${t('withRank', { amount: money(option.rankDiscountVnd!) })}`}
                      </b>
                    ) : (
                      <i>{option.reason}</i>
                    )}
                    {option.eligible && option.rankReason && (
                      <small className="pick-rank-note">{option.rankReason}</small>
                    )}
                    <small className="pick-expiry">
                      {option.code} ·{' '}
                      {t('expires', {
                        date: new Date(option.expiresAt).toLocaleDateString(locale === 'en' ? 'en-GB' : 'vi-VN', {
                          day: '2-digit',
                          month: '2-digit',
                          // Long-lived codes show the year so "20/10" is not read as today.
                          ...(new Date(option.expiresAt).getFullYear() !== new Date().getFullYear()
                            ? { year: 'numeric' as const }
                            : {}),
                        }),
                      })}
                    </small>
                  </span>
                  <span className="pick-radio" aria-hidden="true" />
                </button>
                {option.terms && (
                  <button
                    type="button"
                    className="pick-terms-toggle"
                    aria-expanded={termsOpen === option.code}
                    aria-label={`${t('terms')}: ${option.code}`}
                    onClick={() => setTermsOpen((current) => (current === option.code ? null : option.code))}
                  >
                    {t('terms')}
                    <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
                      <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                    </svg>
                  </button>
                )}
              </div>
              {option.terms && termsOpen === option.code && (
                <div className="pick-terms">
                  <VoucherTermsList
                    terms={option.terms}
                    reason={option.eligible ? null : option.reason}
                    failing={option.eligible ? null : option.reasonTerm}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}
