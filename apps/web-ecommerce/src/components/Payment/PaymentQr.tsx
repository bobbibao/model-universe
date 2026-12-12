'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { QRCodeSVG } from 'qrcode.react';
import { showToast } from '@/shared/client/utils/toast';
import { formatVND } from '@/shared/server/utils/utils';

export interface QrPayment {
  amountVnd: number;
  qrCode: string | null;
  checkoutUrl: string | null;
  bankBin?: string | null;
  accountNumber: string | null;
  accountName: string | null;
  description: string | null;
}

// The receiving bank by its NAPAS BIN (payOS returns the BIN of the account the QR pays into).
const BANKS: Record<string, { short: string; name: string; color: string }> = {
  '970422': { short: 'MB', name: 'Ngân hàng TMCP Quân đội (MB)', color: '#1e3a8a' },
  '970436': { short: 'VCB', name: 'Ngân hàng TMCP Ngoại thương Việt Nam', color: '#0f7a3d' },
  '970415': { short: 'CTG', name: 'Ngân hàng TMCP Công thương Việt Nam', color: '#0f4c81' },
  '970418': { short: 'BIDV', name: 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam', color: '#00695c' },
  '970407': { short: 'TCB', name: 'Ngân hàng TMCP Kỹ thương Việt Nam', color: '#b91c1c' },
  '970416': { short: 'ACB', name: 'Ngân hàng TMCP Á Châu', color: '#1d4ed8' },
  '970432': { short: 'VPB', name: 'Ngân hàng TMCP Việt Nam Thịnh Vượng', color: '#047857' },
  '970423': { short: 'TPB', name: 'Ngân hàng TMCP Tiên Phong', color: '#6d28d9' },
};

const secondsLeft = (expiresAt: string | Date, offsetMs: number) =>
  Math.max(0, Math.floor((new Date(expiresAt).getTime() - (Date.now() + offsetMs)) / 1000));
export const clock = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

// The countdown to a payment's expiry, following the server clock (`serverTime` at the moment the data was read).
export function useCountdown(
  expiresAt: string | Date | null | undefined,
  serverTime: string | Date | null | undefined,
) {
  const offset = useRef(0);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!expiresAt) return;
    offset.current = serverTime ? new Date(serverTime).getTime() - Date.now() : 0;
    setSeconds(secondsLeft(expiresAt, offset.current));
    const timer = setInterval(() => setSeconds(secondsLeft(expiresAt, offset.current)), 1000);
    return () => clearInterval(timer);
  }, [expiresAt, serverTime]);
  return seconds;
}

const CopyIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <rect x="9" y="9" width="11" height="11" rx="2.5" />
    <path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15" />
  </svg>
);

// A VietQR payment (payOS), laid out like the banks' own transfer screens: the code to scan on the left with its
// countdown; on the right the receiving bank, the account holder and the three things to type when transferring by
// hand (account number, exact amount, memo), each with a copy button.
export default function PaymentQr({ payment, seconds }: { payment: QrPayment; seconds: number }) {
  const t = useTranslations('checkoutPayment'),
    locale = useLocale();
  const [copied, setCopied] = useState<string | null>(null);
  const bank = payment.bankBin ? BANKS[payment.bankBin] : undefined;
  const amount = formatVND(payment.amountVnd, locale);
  const copy = (value: string | null | undefined, label: string) => {
    if (!value) return;
    void navigator.clipboard?.writeText(value).then(() => {
      setCopied(label);
      setTimeout(() => setCopied((current) => (current === label ? null : current)), 1600);
      showToast.success(t('copied', { label }));
    });
  };
  const field = (label: string, value: string | null | undefined, copyValue?: string, emphasis = false) =>
    value ? (
      <div className={`pay-qr-field${emphasis ? ' is-emphasis' : ''}`} key={label}>
        <dt>{label}</dt>
        <dd>
          <span>{value}</span>
          {copyValue && (
            <button
              type="button"
              className={copied === label ? 'is-copied' : ''}
              onClick={() => copy(copyValue, label)}
              aria-label={t('copy', { label })}
            >
              <CopyIcon />
              {copied === label ? t('copiedShort') : t('copyShort')}
            </button>
          )}
        </dd>
      </div>
    ) : null;
  return (
    <div className="pay-qr">
      <p className="pay-qr-lead">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
          <path d="M10.5 18.5h3" />
        </svg>
        <span>{t.rich('lead', { b: (chunks) => <strong>{chunks}</strong> })}</span>
      </p>
      <div className="pay-qr-body">
        <figure className="pay-qr-code">
          <div className="pay-qr-timer" role="timer" data-urgent={seconds > 0 && seconds < 120 ? '' : undefined}>
            {t('timeLeft', { time: clock(seconds) })}
          </div>
          <div className="pay-qr-frame">
            <span className="pay-qr-wordmark" aria-hidden="true">
              Viet<b>QR</b>
            </span>
            {payment.qrCode ? (
              <QRCodeSVG value={payment.qrCode} size={216} marginSize={1} title={t('qrAlt')} />
            ) : (
              <p className="mu-note">{t('qrUnavailable')}</p>
            )}
            <figcaption>
              <span>napas 247</span>
              {bank && <span>{bank.short}</span>}
            </figcaption>
          </div>
          {payment.checkoutUrl && (
            <a className="pay-qr-alt" href={payment.checkoutUrl} target="_blank" rel="noreferrer">
              {t('openPayos')}
            </a>
          )}
        </figure>
        <div className="pay-qr-info">
          <div className="pay-qr-bank">
            <span className="pay-qr-bank-mark" style={{ background: bank?.color ?? '#102a43' }} aria-hidden="true">
              {bank?.short ?? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <path d="M3 10 12 4l9 6M5 10v8M19 10v8M9.5 10v8M14.5 10v8M3 20h18" />
                </svg>
              )}
            </span>
            <span>
              <small>{t('bank')}</small>
              <strong>{bank?.name ?? t('bankFallback')}</strong>
            </span>
          </div>
          <dl>
            {field(t('accountName'), payment.accountName)}
            {field(t('accountNumber'), payment.accountNumber, payment.accountNumber ?? undefined)}
            {field(t('amount'), amount, String(payment.amountVnd), true)}
            {field(t('memo'), payment.description, payment.description ?? undefined, true)}
          </dl>
          <p className="pay-qr-note">
            {t.rich('exactNote', {
              amount,
              memo: payment.description ?? '',
              b: (chunks) => <strong>{chunks}</strong>,
            })}
          </p>
        </div>
      </div>
    </div>
  );
}
