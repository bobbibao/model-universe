'use client';

import { bankNameOf } from '@mu/domain';
import { Button, Icon, useCountdown, useToast } from '@mu/ui';
import { useTranslations } from 'next-intl';
import { QRCodeSVG } from 'qrcode.react';
import { type ReactNode, useRef } from 'react';
import type { CheckoutSession } from '@/features/checkout/checkout';
import { useCopy } from '@/lib/use-copy';
import { useShopFormat } from '@/lib/use-shop-format';
import { saveQr } from '../save-qr';
import { useDeadline } from '../use-deadline';

type Payment = NonNullable<CheckoutSession['payment']>;

const QR_SIZE = 208;

interface IPaymentRowProps {
  readonly label: string;
  readonly value: string;
  /** What is copied: an amount without the signs a bank app does not take. */
  readonly copied?: string;
}

const PaymentRow = ({ label, value, copied }: IPaymentRowProps) => {
  const t = useTranslations('payment');
  const copy = useCopy();
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <dt className="text-xs text-muted">{label}</dt>
        <dd className="font-semibold wrap-anywhere text-ink tabular-nums">{value}</dd>
      </div>
      {copied === undefined ? null : (
        <Button
          type="button"
          variant="ghost"
          aria-label={t('copy', { label })}
          onClick={() => {
            copy(copied, t('copied', { label }), t('copyFailed', { label }));
          }}
        >
          <Icon name="copy" size={16} />
          {t('copyShort')}
        </Button>
      )}
    </div>
  );
};

export interface IPaymentQrProps {
  readonly payment: Payment;
  /** What the page waits for. */
  readonly waiting: ReactNode;
}

/** A VietQR code with the same transfer in words, for who pays on the device that shows it. */
export const PaymentQr = ({ payment, waiting }: IPaymentQrProps) => {
  const t = useTranslations('payment');
  const { money } = useShopFormat();
  const left = useCountdown(useDeadline(payment.expiresAt, payment.serverTime));
  const { notify } = useToast();
  const code = useRef<SVGSVGElement>(null);
  const { qrCode, bankBin, accountNumber, accountName, amountVnd, description, checkoutUrl } = payment;

  const save = (): void => {
    if (!code.current) return;
    saveQr(code.current, `${description}.png`).then(
      () => notify({ tone: 'success', title: t('qrSaved') }),
      () => notify({ tone: 'warning', title: t('qrNotSaved') }),
    );
  };

  return (
    <div className="grid gap-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
      <div className="justify-self-center text-center">
        {qrCode ? (
          <div className="rounded-card border border-ivory-line bg-white p-3">
            <QRCodeSVG ref={code} value={qrCode} size={QR_SIZE} title={t('qrAlt')} />
          </div>
        ) : (
          <p className="max-w-52 text-sm text-muted">{t('qrUnavailable')}</p>
        )}
        {left ? (
          <p className="mt-2 text-sm text-ink">
            {t('timeLeft')} <strong className="font-semibold tabular-nums">{left.clock.replace(/^00:/, '')}</strong>
          </p>
        ) : null}
        {qrCode ? (
          <Button type="button" variant="ghost" onClick={save}>
            {t('saveQr')}
          </Button>
        ) : null}
      </div>
      <div className="min-w-0">
        <p className="text-sm leading-6 text-ink-muted">{t('lead')}</p>
        <dl className="mt-2 divide-y divide-ivory-line">
          <PaymentRow label={t('amount')} value={money(amountVnd)} copied={String(amountVnd)} />
          <PaymentRow label={t('memo')} value={description} copied={description} />
          {bankBin ? <PaymentRow label={t('bank')} value={bankNameOf(bankBin) ?? t('bankFallback')} /> : null}
          {accountNumber ? (
            <PaymentRow label={t('accountNumber')} value={accountNumber} copied={accountNumber} />
          ) : null}
          {accountName ? <PaymentRow label={t('accountName')} value={accountName} /> : null}
        </dl>
        <p className="mt-3 text-sm leading-6 text-muted">{t('exactNote')}</p>
        <p role="status" className="mt-3 flex items-center gap-2 text-sm font-medium text-ink">
          <span aria-hidden="true" className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-brand" />
          {waiting}
        </p>
        <Button asChild variant="link" className="mt-1 px-0">
          <a href={checkoutUrl} target="_blank" rel="noopener noreferrer">
            {t('openPayos')}
            <Icon name="external-link" size={15} />
          </a>
        </Button>
      </div>
    </div>
  );
};
