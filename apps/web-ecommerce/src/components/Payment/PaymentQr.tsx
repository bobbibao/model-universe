'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import { showToast } from '@/shared/client/utils/toast';
import { copyText } from '@/shared/client/utils/copyText';
import { useCurrentUser } from '@/shared/client/providers/CurrentUserProvider';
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

// The receiving bank by its NAPAS BIN (payOS returns the BIN of the account the QR pays into). `code` names the bank's
// logo on the VietQR CDN, the same artwork the banks' and payOS' own payment screens show.
const BANKS: Record<string, { code: string; short: string; name: string }> = {
  '970422': { code: 'MB', short: 'MB', name: 'Ngân hàng TMCP Quân đội' },
  '970436': { code: 'VCB', short: 'VCB', name: 'Ngân hàng TMCP Ngoại thương Việt Nam' },
  '970415': { code: 'ICB', short: 'VietinBank', name: 'Ngân hàng TMCP Công thương Việt Nam' },
  '970418': { code: 'BIDV', short: 'BIDV', name: 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam' },
  '970407': { code: 'TCB', short: 'TCB', name: 'Ngân hàng TMCP Kỹ thương Việt Nam' },
  '970416': { code: 'ACB', short: 'ACB', name: 'Ngân hàng TMCP Á Châu' },
  '970432': { code: 'VPB', short: 'VPB', name: 'Ngân hàng TMCP Việt Nam Thịnh Vượng' },
  '970423': { code: 'TPB', short: 'TPB', name: 'Ngân hàng TMCP Tiên Phong' },
};
const bankLogo = (code: string) => `https://cdn.vietqr.io/img/${code}.png`;
// The full Model Universe logo (mark and name) heading the saved QR picture.
const BRAND_LOGO = '/brand/logo-full.webp?v=20261213';

// The VietQR scheme marks, drawn here (no third-party request): the wordmark above the code, the "V" in its centre.
const VIETQR_RED = '#E52F33',
  VIETQR_DARK_RED = '#A8192E',
  VIETQR_NAVY = '#1A3A8F';
const VietQrWordmark = () => (
  <svg className="pay-qr-vietqr" viewBox="0 0 210 52" role="img" aria-label="VietQR">
    <path d="M2 6h15l14 30-7 14z" fill={VIETQR_DARK_RED} />
    <path d="M24 50 45 6h15L38 50z" fill={VIETQR_RED} />
    <text x="62" y="47" fontFamily="Arial, Helvetica, sans-serif" fontWeight="800" fontSize="40" letterSpacing="-1">
      <tspan fill={VIETQR_RED}>IET</tspan>
      <tspan fill={VIETQR_NAVY}>QR</tspan>
    </text>
  </svg>
);
const V_MARK = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60"><rect width="60" height="60" rx="10" fill="#fff"/><path d="M10 14h11l11 24-5 10z" fill="${VIETQR_DARK_RED}"/><path d="M27 48 44 14h9L36 48z" fill="${VIETQR_RED}"/></svg>`,
)}`;
const NapasMark = () => (
  <svg className="pay-qr-napas" viewBox="0 0 120 28" role="img" aria-label="napas 247">
    <text x="0" y="21" fontFamily="Arial, Helvetica, sans-serif" fontWeight="800" fontStyle="italic" fontSize="21">
      <tspan fill="#1A3A8F">napas</tspan>
      <tspan fill="#40B04A" dx="3">
        247
      </tspan>
    </text>
  </svg>
);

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

const DownloadIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14" />
  </svg>
);

const dataUrlFile = (url: string, name: string) => {
  const bytes = atob(url.split(',')[1]);
  const buffer = new Uint8Array(bytes.length);
  for (let index = 0; index < bytes.length; index += 1) buffer[index] = bytes.charCodeAt(index);
  return new File([buffer], name, { type: 'image/png' });
};

// A VietQR payment (payOS), laid out like the banks' own transfer screens: the code to scan on the left with its
// countdown; on the right the receiving bank, the account holder and the three things to type when transferring by
// hand (account number, exact amount, memo), each with a copy button.
export default function PaymentQr({ payment, seconds }: { payment: QrPayment; seconds: number }) {
  const t = useTranslations('checkoutPayment'),
    locale = useLocale();
  const [copied, setCopied] = useState<string | null>(null);
  const qrCanvas = useRef<HTMLCanvasElement>(null);
  const { user } = useCurrentUser();
  const bank = payment.bankBin ? BANKS[payment.bankBin] : undefined;
  const amount = formatVND(payment.amountVnd, locale);
  const copy = (value: string | null | undefined, label: string) => {
    if (!value) return;
    void copyText(value, { done: t('copied', { label }), failed: t('copyFailed', { label }) }).then((ok) => {
      if (!ok) return;
      setCopied(label);
      setTimeout(() => setCopied((current) => (current === label ? null : current)), 1600);
    });
  };
  // The QR as a picture the customer keeps: banking apps scan a code from a photo in the gallery, which is how people pay
  // from the phone the QR is shown on. The picture shows the same VietQR card as the page (wordmark, framed code with its
  // "V", napas 247 and the bank) under the shop's logo, then the amount, the memo and the account, so a transfer by hand
  // from it is just as exact. On a phone the share sheet offers "Save image" (Photos); elsewhere it downloads.
  // The logo and the bank logo are loaded ahead (same origin, so the canvas stays exportable) to keep the click
  // synchronous: iOS only opens the share sheet straight from the tap.
  const artwork = useRef<{ logo?: HTMLImageElement; bank?: HTMLImageElement }>({});
  useEffect(() => {
    if (!payment.qrCode) return;
    const load = (src: string, key: 'logo' | 'bank') => {
      const image = new Image();
      image.onload = () => (artwork.current[key] = image);
      image.src = src;
    };
    load(BRAND_LOGO, 'logo');
    if (bank) load(`/_next/image?url=${encodeURIComponent(bankLogo(bank.code))}&w=256&q=90`, 'bank');
  }, [payment.qrCode, bank]);
  const saveImage = () => {
    const code = qrCanvas.current;
    if (!code) return;
    const at = new Date(Date.now() + seconds * 1000);
    const two = (value: number) => String(value).padStart(2, '0');
    const expires = `${two(at.getHours())}:${two(at.getMinutes())}, ${two(at.getDate())}/${two(at.getMonth() + 1)}`;
    const rows = [
      [t('memo'), payment.description],
      [t('bank'), bank?.short],
      [t('accountNumber'), payment.accountNumber],
      [t('accountName'), payment.accountName],
    ].filter((row): row is [string, string] => Boolean(row[1]));
    // Layout on a 1080px-wide canvas: a navy band with the logo, then a white card holding the VietQR block and the
    // transfer details; the card overlaps the band by 64px.
    const width = 1080,
      cardX = 72,
      cardW = width - cardX * 2,
      cardTop = 360,
      wordTop = cardTop + 64,
      frameTop = wordTop + 96 + 28,
      frameSize = 640,
      footTop = frameTop + frameSize + 36,
      leadY = footTop + 56 + 64,
      amountTop = leadY + 56,
      rowsTop = amountTop + 170,
      rowH = 84,
      pillTop = rowsTop + rows.length * rowH + 40,
      cardBottom = pillTop + 64 + 56,
      height = cardBottom + 72;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const family = getComputedStyle(document.body).fontFamily || 'sans-serif';
    const text = (
      value: string,
      x: number,
      y: number,
      size: number,
      color: string,
      weight = 400,
      align: CanvasTextAlign = 'center',
      max = cardW - 112,
    ) => {
      ctx.font = `${weight} ${size}px ${family}`;
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.fillText(value, x, y, max);
    };
    const rounded = (x: number, y: number, w: number, h: number, r: number) => {
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
      else ctx.rect(x, y, w, h); // Safari before 16
    };
    // Ground, band and logo.
    ctx.fillStyle = '#eef2f7';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#102a43';
    ctx.fillRect(0, 0, width, cardTop + 64);
    const logo = artwork.current.logo;
    if (logo) {
      const logoH = 248,
        logoW = (logo.naturalWidth / logo.naturalHeight) * logoH;
      ctx.drawImage(logo, (width - logoW) / 2, 48, logoW, logoH);
    } else text('Model Universe', width / 2, 200, 56, '#ffffff', 600);
    // The card.
    ctx.save();
    ctx.shadowColor = 'rgba(16, 42, 67, 0.14)';
    ctx.shadowBlur = 48;
    ctx.shadowOffsetY = 16;
    ctx.fillStyle = '#ffffff';
    rounded(cardX, cardTop, cardW, cardBottom - cardTop, 32);
    ctx.fill();
    ctx.restore();
    // VietQR wordmark, drawn from the same shapes as the page's SVG (viewBox 210 x 52).
    const wordScale = 96 / 52;
    ctx.save();
    ctx.translate((width - 210 * wordScale) / 2, wordTop);
    ctx.scale(wordScale, wordScale);
    ctx.fillStyle = VIETQR_DARK_RED;
    ctx.fill(new Path2D('M2 6h15l14 30-7 14z'));
    ctx.fillStyle = VIETQR_RED;
    ctx.fill(new Path2D('M24 50 45 6h15L38 50z'));
    ctx.font = '800 40px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('IET', 62, 47);
    const ietWidth = ctx.measureText('IET').width;
    ctx.fillStyle = VIETQR_NAVY;
    ctx.fillText('QR', 62 + ietWidth - 1, 47);
    ctx.restore();
    // The framed code with the "V" in its centre, as on the page.
    const frameX = (width - frameSize) / 2;
    ctx.strokeStyle = VIETQR_NAVY;
    ctx.lineWidth = 4;
    ctx.strokeRect(frameX, frameTop, frameSize, frameSize);
    const inset = 32,
      qrSize = frameSize - inset * 2;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(code, frameX + inset, frameTop + inset, qrSize, qrSize);
    ctx.imageSmoothingEnabled = true;
    const markSize = Math.round(qrSize * (44 / 232)),
      markX = (width - markSize) / 2,
      markY = frameTop + (frameSize - markSize) / 2;
    ctx.save();
    ctx.translate(markX, markY);
    ctx.scale(markSize / 60, markSize / 60);
    ctx.fillStyle = '#ffffff';
    rounded(0, 0, 60, 60, 10);
    ctx.fill();
    ctx.fillStyle = VIETQR_DARK_RED;
    ctx.fill(new Path2D('M10 14h11l11 24-5 10z'));
    ctx.fillStyle = VIETQR_RED;
    ctx.fill(new Path2D('M27 48 44 14h9L36 48z'));
    ctx.restore();
    // napas 247 | bank logo.
    const napasScale = 56 / 28,
      napasW = 116 * napasScale,
      bankLogoImage = artwork.current.bank,
      bankH = 56,
      bankW = bankLogoImage ? (bankLogoImage.naturalWidth / bankLogoImage.naturalHeight) * bankH : 0,
      gap = 40,
      rowW = napasW + (bankW ? gap * 2 + 3 + bankW : 0);
    let footX = (width - rowW) / 2;
    ctx.save();
    ctx.translate(footX, footTop);
    ctx.scale(napasScale, napasScale);
    ctx.font = 'italic 800 21px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = VIETQR_NAVY;
    ctx.fillText('napas', 0, 21);
    ctx.fillStyle = '#40B04A';
    ctx.fillText('247', ctx.measureText('napas').width + 4, 21);
    ctx.restore();
    if (bankLogoImage) {
      footX += napasW + gap;
      ctx.fillStyle = VIETQR_NAVY;
      ctx.fillRect(footX, footTop - 4, 3, 64);
      ctx.drawImage(bankLogoImage, footX + 3 + gap, footTop, bankW, bankH);
    }
    text(t('imageLead'), width / 2, leadY, 28, '#606a7f');
    // Amount, then the transfer details as label / value rows.
    ctx.fillStyle = '#e4e9f0';
    ctx.fillRect(cardX + 56, amountTop - 8, cardW - 112, 2);
    text(t('amount'), width / 2, amountTop + 56, 28, '#606a7f');
    text(amount, width / 2, amountTop + 132, 72, '#102a43', 600);
    rows.forEach(([label, value], index) => {
      const y = rowsTop + index * rowH;
      ctx.fillStyle = '#eef1f5';
      ctx.fillRect(cardX + 56, y, cardW - 112, 2);
      text(label, cardX + 56, y + 54, 28, '#606a7f', 400, 'left', 300);
      text(value, cardX + cardW - 56, y + 54, 32, '#111827', label === t('memo') ? 600 : 500, 'right', cardW - 420);
    });
    // Expiry, a quiet amber pill.
    const expiry = t('imageExpires', { time: expires });
    ctx.font = `500 28px ${family}`;
    const pillW = ctx.measureText(expiry).width + 64;
    ctx.fillStyle = '#fdf3dc';
    rounded((width - pillW) / 2, pillTop, pillW, 64, 32);
    ctx.fill();
    text(expiry, width / 2, pillTop + 42, 28, '#7a5c1e', 500);
    const url = canvas.toDataURL('image/png');
    const name = `QR-thanh-toan-${payment.description || payment.amountVnd}.png`.replace(/[^\w.-]+/g, '-');
    const file = dataUrlFile(url, name);
    const download = () => {
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      showToast.success(t('qrSaved'));
    };
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      navigator.share({ files: [file] }).catch((error: unknown) => {
        if ((error as Error)?.name !== 'AbortError') download();
      });
      return;
    }
    download();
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
          <VietQrWordmark />
          <div className="pay-qr-frame">
            {payment.qrCode ? (
              <QRCodeSVG
                value={payment.qrCode}
                size={232}
                marginSize={1}
                level="M"
                title={t('qrAlt')}
                imageSettings={{ src: V_MARK, height: 44, width: 44, excavate: true }}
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
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="pay-qr-bank-logo" src={bankLogo(bank.code)} alt={bank.short} height={30} />
              </>
            )}
          </figcaption>
          <div className="pay-qr-timer" role="timer" data-urgent={seconds > 0 && seconds < 120 ? '' : undefined}>
            {t('timeLeft', { time: clock(seconds) })}
          </div>
          {payment.qrCode && (
            <>
              <QRCodeCanvas ref={qrCanvas} value={payment.qrCode} size={680} marginSize={0} level="M" hidden />
              <button type="button" className="pay-qr-save" onClick={saveImage}>
                <DownloadIcon />
                {t('saveQr')}
              </button>
            </>
          )}
          {/* The hosted payOS page is a support tool: staff only, customers pay here. */}
          {payment.checkoutUrl && user?.role === 'ADMIN' && (
            <a className="pay-qr-alt" href={payment.checkoutUrl} target="_blank" rel="noreferrer">
              {t('openPayos')}
            </a>
          )}
        </figure>
        <div className="pay-qr-info">
          <div className="pay-qr-bank">
            <span className="pay-qr-bank-mark" aria-hidden="true">
              {bank ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={bankLogo(bank.code)} alt="" />
              ) : (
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
