'use client';

import { useTranslations } from 'next-intl';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useToast } from '@/components/toast';
import type { CheckoutSession } from '@/features/checkout/utils/checkout';
import { useSession } from '@/features/session/components/session-provider';
import { useCopy } from '@/lib/use-copy';
import { useShopFormat } from '@/lib/use-shop-format';
import { drawQrCard } from '../utils/draw-qr-card';
import { savePicture } from '../utils/save-picture';
import { clockOf } from '../hooks/use-seconds-left';
import { bankLogoOf, bankOf, type IBank, V_MARK, VIETQR, WORDMARK } from '../utils/vietqr';

type Payment = NonNullable<CheckoutSession['payment']>;

const SHOP_LOGO = '/brand/logo-full.webp';
const URGENT_SECONDS = 120;
const COPIED_MS = 1600;
const QR_SIZE = 232;
const MARK_SIZE = 44;
const PICTURE_QR_SIZE = 680;
const FONT = { fontFamily: 'Arial, Helvetica, sans-serif', fontWeight: '800' } as const;
const STROKE = { fill: 'none', stroke: 'currentColor', strokeWidth: '1.8', strokeLinecap: 'round' } as const;

const vMark = V_MARK.shapes.map(({ path, color }) => `<path d="${path}" fill="${color}"/>`).join('');
const V_MARK_URL = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60"><rect width="60" height="60" rx="10" fill="#fff"/>${vMark}</svg>`,
)}`;

const strong = (words: ReactNode) => <strong>{words}</strong>;

const Wordmark = () => (
  <svg className="pay-qr-vietqr" viewBox="0 0 210 52" role="img" aria-label="VietQR">
    {WORDMARK.shapes.map(({ path, color }) => (
      <path key={path} d={path} fill={color} />
    ))}
    <text x="62" y="47" {...FONT} fontSize="40" letterSpacing="-1">
      <tspan fill={VIETQR.red}>IET</tspan>
      <tspan fill={VIETQR.navy}>QR</tspan>
    </text>
  </svg>
);

const NapasMark = () => (
  <svg className="pay-qr-napas" viewBox="0 0 120 28" role="img" aria-label="napas 247">
    <text x="0" y="21" {...FONT} fontStyle="italic" fontSize="21">
      <tspan fill={VIETQR.navy}>napas</tspan>
      <tspan fill={VIETQR.green} dx="3">
        247
      </tspan>
    </text>
  </svg>
);

interface ITransferFieldProps {
  readonly label: string;
  readonly value: string | null;
  /** What is copied: an amount without the signs a bank app does not take. */
  readonly copied?: string | null;
  readonly isEmphasis?: boolean;
}

const TransferField = ({ label, value, copied, isEmphasis = false }: ITransferFieldProps) => {
  const t = useTranslations('checkoutPayment');
  const copy = useCopy();
  const [isCopied, setIsCopied] = useState(false);
  if (!value) return null;
  return (
    <div className={`pay-qr-field${isEmphasis ? ' is-emphasis' : ''}`}>
      <dt>{label}</dt>
      <dd>
        <span>{value}</span>
        {copied && (
          <button
            type="button"
            className={isCopied ? 'is-copied' : ''}
            onClick={() => {
              copy(copied, t('copied', { label }), t('copyFailed', { label }), () => {
                setIsCopied(true);
                setTimeout(() => {
                  setIsCopied(false);
                }, COPIED_MS);
              });
            }}
            aria-label={t('copy', { label })}
          >
            <svg viewBox="0 0 24 24" {...STROKE} aria-hidden="true">
              <rect x="9" y="9" width="11" height="11" rx="2.5" />
              <path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15" />
            </svg>
            {isCopied ? t('copiedShort') : t('copyShort')}
          </button>
        )}
      </dd>
    </div>
  );
};

/** Loaded ahead, so that saving needs no wait: iOS opens its sheet only within the tap. */
const usePicture = (url: string | null) => {
  const picture = useRef<HTMLImageElement>(undefined);
  useEffect(() => {
    if (url === null) return;
    const image = new Image();
    image.onload = () => {
      picture.current = image;
    };
    image.src = url;
  }, [url]);
  return picture;
};

interface IPaymentQrProps {
  readonly payment: Payment;
  /** Until the code ends. */
  readonly seconds: number;
}

interface ISaveQrProps extends IPaymentQrProps {
  readonly code: string;
  readonly bank: IBank | undefined;
}

const two = (value: number): string => String(value).padStart(2, '0');
const shortTime = (at: Date): string =>
  `${two(at.getHours())}:${two(at.getMinutes())}, ${two(at.getDate())}/${two(at.getMonth() + 1)}`;

const SaveQr = ({ payment, seconds, code, bank }: ISaveQrProps) => {
  const t = useTranslations('checkoutPayment');
  const { money } = useShopFormat();
  const { notify } = useToast();
  const drawn = useRef<HTMLCanvasElement>(null);
  const shopLogo = usePicture(SHOP_LOGO);
  // Through this host, so that the canvas may be read.
  const bankLogo = usePicture(bank ? `/_next/image?url=${encodeURIComponent(bankLogoOf(bank))}&w=256&q=75` : null);
  const { amountVnd, description, accountNumber, accountName } = payment;

  const save = (): void => {
    if (!drawn.current) return;
    const rows = [
      { label: t('memo'), value: description, isStrong: true },
      { label: t('bank'), value: bank?.short, isStrong: false },
      { label: t('accountNumber'), value: accountNumber, isStrong: false },
      { label: t('accountName'), value: accountName, isStrong: false },
    ];
    const card = drawQrCard({
      ...{ code: drawn.current, shopLogo: shopLogo.current, bankLogo: bankLogo.current },
      ...{ lead: t('imageLead'), amountLabel: t('amount'), amount: money(amountVnd) },
      rows: rows.flatMap(({ value, ...row }) => (value ? [{ ...row, value }] : [])),
      expiry: t('imageExpires', { time: shortTime(new Date(Date.now() + seconds * 1000)) }),
    });
    if (!card) return;
    const name = `QR-thanh-toan-${description || String(amountVnd)}.png`.replaceAll(/[^\w.-]+/g, '-');
    savePicture(card, name, () => {
      notify({ tone: 'success', title: t('qrSaved') });
    });
  };

  return (
    <>
      <QRCodeCanvas ref={drawn} value={code} size={PICTURE_QR_SIZE} marginSize={0} level="M" hidden />
      <button type="button" className="pay-qr-save" onClick={save}>
        <svg viewBox="0 0 24 24" {...STROKE} aria-hidden="true">
          <path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" />
        </svg>
        {t('saveQr')}
      </button>
    </>
  );
};

const CodeFigure = ({ payment, seconds }: IPaymentQrProps) => {
  const t = useTranslations('checkoutPayment');
  const { account } = useSession();
  const { qrCode, bankBin, checkoutUrl } = payment;
  const bank = bankOf(bankBin);
  return (
    <figure className="pay-qr-code">
      <Wordmark />
      <div className="pay-qr-frame">
        {qrCode ? (
          <QRCodeSVG
            value={qrCode}
            size={QR_SIZE}
            marginSize={1}
            level="M"
            title={t('qrAlt')}
            imageSettings={{ src: V_MARK_URL, height: MARK_SIZE, width: MARK_SIZE, excavate: true }}
          />
        ) : (
          <p className="mu-note">{t('qrUnavailable')}</p>
        )}
      </div>
      <figcaption>
        <NapasMark />
        {bank && (
          <>
            <span className="pay-qr-divider" aria-hidden="true" />
            <img className="pay-qr-bank-logo" src={bankLogoOf(bank)} alt={bank.short} height={30} />
          </>
        )}
      </figcaption>
      <div className="pay-qr-timer" role="timer" data-urgent={seconds > 0 && seconds < URGENT_SECONDS ? '' : undefined}>
        {t('timeLeft', { time: clockOf(seconds) })}
      </div>
      {qrCode && <SaveQr {...{ payment, seconds, bank }} code={qrCode} />}
      {/* The page of the payment service helps the staff to support; customers pay here. */}
      {checkoutUrl && account?.role === 'ADMIN' && (
        <a className="pay-qr-alt" href={checkoutUrl} target="_blank" rel="noreferrer">
          {t('openPayos')}
        </a>
      )}
    </figure>
  );
};

/** A VietQR code with the same transfer in words, for who pays on the device that shows it. */
export const PaymentQr = ({ payment, seconds }: IPaymentQrProps) => {
  const t = useTranslations('checkoutPayment');
  const { money } = useShopFormat();
  const { amountVnd, description, bankBin, accountName, accountNumber } = payment;
  const bank = bankOf(bankBin);
  const amount = money(amountVnd);
  return (
    <div className="pay-qr">
      <p className="pay-qr-lead">
        <svg viewBox="0 0 24 24" {...STROKE} strokeWidth="1.7" aria-hidden="true">
          <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
          <path d="M10.5 18.5h3" />
        </svg>
        <span>{t.rich('lead', { b: strong })}</span>
      </p>
      <div className="pay-qr-body">
        <CodeFigure payment={payment} seconds={seconds} />
        <div className="pay-qr-info">
          <div className="pay-qr-bank">
            <span className="pay-qr-bank-mark" aria-hidden="true">
              {bank ? (
                <img src={bankLogoOf(bank)} alt="" />
              ) : (
                <svg viewBox="0 0 24 24" {...STROKE}>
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
            <TransferField label={t('accountName')} value={accountName} />
            <TransferField label={t('accountNumber')} value={accountNumber} copied={accountNumber} />
            <TransferField label={t('amount')} value={amount} copied={String(amountVnd)} isEmphasis />
            <TransferField label={t('memo')} value={description} copied={description} isEmphasis />
          </dl>
          <p className="pay-qr-note">{t.rich('exactNote', { amount, memo: description, b: strong })}</p>
        </div>
      </div>
    </div>
  );
};
