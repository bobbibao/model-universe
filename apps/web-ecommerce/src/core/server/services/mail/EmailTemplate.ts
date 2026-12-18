/**
 * Model Universe - transactional email templates.
 *
 * One layout for every email: a slim navy band with the logo and the shop's name, then a white card whose status line (a
 * small coloured mark with a check, a cross, an exclamation mark or an "i", a badge, then the title) says what happened:
 * green for success, blue for information and shipping, amber for something to do, red for cancelled or refused,
 * navy for account and security. Table-based and inline-styled for Gmail, Apple Mail and Outlook.
 */

import { siteUrl } from '../../../../shared/server/utils/SiteUrl';

const SHOP_TAGLINE = 'Mô hình Gunpla & Mecha Collectibles chính hãng';
const SHOP_PHONE = '0373725104';
const SHOP_EMAIL = 'support@modeluniverse.vn';
const SHOP_ADDRESS = '730/126 Đ. Lê Đức Thọ, An Hội Đông, Hồ Chí Minh, Việt Nam';
// The shop's public address, read when an email is built (not when this module loads, which can be before the
// environment is loaded: links then pointed at localhost).
const baseUrl = () => siteUrl();
// PNG, not WebP: Outlook and some webmail clients do not show WebP.
const logoUrl = () => `${baseUrl()}/brand/email-logo.png?v=20261213`;

const NAVY = '#102a43';
const INK = '#1f2933';
const MUTED = '#627d98';
const HAIRLINE = '#e4e9f0';
const GROUND = '#eef2f7';
const PANEL = '#f7f9fb';
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export type EmailTone = 'success' | 'info' | 'warning' | 'danger' | 'brand';

const TONES: Record<EmailTone, { main: string; soft: string; ink: string; glyph: string }> = {
  success: { main: '#1f9d55', soft: '#e7f6ed', ink: '#146c3b', glyph: '&#10003;' },
  info: { main: '#2563eb', soft: '#e8f0fe', ink: '#1d4ed8', glyph: 'i' },
  warning: { main: '#d97706', soft: '#fdf3dc', ink: '#8a5a00', glyph: '!' },
  danger: { main: '#dc2626', soft: '#fdecec', ink: '#b42318', glyph: '&#10005;' },
  brand: { main: NAVY, soft: '#e8eef5', ink: NAVY, glyph: '&#9679;' },
};

// The tone an email reads as, from its badge and title when the caller does not name one.
export function inferTone(text: string): EmailTone {
  const t = text.toLowerCase();
  if (/otp|mật khẩu|bảo mật|xác thực|khôi phục/.test(t)) return 'brand';
  if (/sắp hết hạn|nhắc|cần |chờ thanh toán|quá hạn thanh toán|hạn chót|cảnh báo/.test(t)) return 'warning';
  if (/huỷ|hủy|từ chối|chưa được chấp thuận|không thành công|thất bại|lỗi|hết hạn|bị/.test(t)) return 'danger';
  if (/thành công|đã giao|đã nhận|xác nhận|hoàn tất|đã thanh toán|điểm|có hàng|hàng mới về|duyệt|chấp thuận|đơn hàng mới|biên lai|ưu đãi/.test(t))
    return 'success';
  return 'info';
}

export const vndText = (amount: number) => `${Math.round(amount).toLocaleString('vi-VN')}&nbsp;₫`;

export interface EmailBaseOptions {
  preheader?: string;
  badge?: string;
  title: string;
  subtitle?: string;
  contentHtml: string;
  actionButton?: {
    text: string;
    url: string;
  };
  noteHtml?: string;
  tone?: EmailTone;
}

/**
 * Master responsive layout wrapper
 */
export function wrapMasterEmailTemplate(opts: EmailBaseOptions): string {
  const { preheader = '', badge, title, subtitle, contentHtml, actionButton, noteHtml } = opts;
  const tone = TONES[opts.tone ?? inferTone(`${badge ?? ''} ${title}`)];

  return `<!DOCTYPE html>
<html lang="vi" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>${title}</title>
  <style type="text/css">
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; }
    body { margin: 0; padding: 0; width: 100% !important; background-color: ${GROUND}; font-family: ${FONT}; color: ${INK}; }
    a { color: ${NAVY}; }
    @media screen and (max-width: 600px) {
      .email-outer { padding: 0 !important; }
      .email-container { width: 100% !important; border-radius: 0 !important; }
      .content-padding { padding-left: 20px !important; padding-right: 20px !important; }
      .mu-amount { font-size: 26px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: ${GROUND};">
  <div style="display: none; max-height: 0px; overflow: hidden; font-size: 1px; line-height: 1px; color: ${GROUND}; opacity: 0;">
    ${preheader || title}
  </div>

  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: ${GROUND};">
    <tr>
      <td align="center" class="email-outer" style="padding: 24px 12px;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" class="email-container" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid ${HAIRLINE};">

          <!-- Brand band: one compact row, the logo beside the shop's name and tagline -->
          <tr>
            <td class="content-padding" style="background-color: ${NAVY}; padding: 14px 40px;">
              <a href="${baseUrl()}" target="_blank" style="text-decoration: none;">
                <table role="presentation" border="0" cellpadding="0" cellspacing="0">
                  <tr>
                    <td valign="middle" style="padding-right: 12px;">
                      <img src="${logoUrl()}" width="42" height="48" alt="Model Universe" style="display: block; width: 42px; height: 48px; color: #ffffff; font-size: 14px; font-weight: 700;">
                    </td>
                    <td valign="middle">
                      <div style="font-size: 15px; font-weight: 700; line-height: 1.2; letter-spacing: 1.5px; color: #ffffff;">MODEL UNIVERSE</div>
                      <div style="margin-top: 2px; font-size: 11.5px; line-height: 1.4; color: #9fb3c8;">${SHOP_TAGLINE}</div>
                    </td>
                  </tr>
                </table>
              </a>
            </td>
          </tr>
          <tr><td style="height: 3px; line-height: 3px; font-size: 0; background-color: ${tone.main};">&nbsp;</td></tr>

          <!-- Status: a small coloured mark and the badge on one line, then the title -->
          <tr>
            <td class="content-padding" style="padding: 24px 40px 0 40px;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center" valign="middle" width="26" height="26" style="width: 26px; height: 26px; border-radius: 13px; background-color: ${tone.main}; color: #ffffff; font-family: Arial, Helvetica, sans-serif; font-size: 14px; font-weight: 700; line-height: 26px; text-align: center;">${tone.glyph}</td>
                  ${badge ? `<td valign="middle" style="padding-left: 10px;"><span style="display: inline-block; padding: 4px 10px; font-size: 12px; font-weight: 600; line-height: 1.3; color: ${tone.ink}; background-color: ${tone.soft}; border-radius: 999px;">${badge}</span></td>` : ''}
                </tr>
              </table>
              <h1 style="margin: 12px 0 0 0; font-size: 21px; font-weight: 700; line-height: 1.35; color: ${NAVY};">${title}</h1>
              ${subtitle ? `<p style="margin: 6px 0 0 0; font-size: 15px; line-height: 1.6; color: #52606d;">${subtitle}</p>` : ''}
            </td>
          </tr>

          <!-- Content -->
          <tr>
            <td class="content-padding" style="padding: 18px 40px 4px 40px; font-size: 14px; line-height: 1.6; color: ${INK};">
              ${contentHtml}

              ${actionButton ? `
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin: 24px 0 8px 0;">
                <tr>
                  <td align="center">
                    <a href="${actionButton.url}" target="_blank" style="display: inline-block; background-color: ${NAVY}; color: #ffffff; font-size: 15px; font-weight: 600; text-decoration: none; padding: 14px 30px; border-radius: 10px; text-align: center;">${actionButton.text}</a>
                  </td>
                </tr>
              </table>
              ` : ''}

              ${noteHtml ? `
              <div style="margin: 20px 0 8px 0; padding: 14px 16px; background-color: ${PANEL}; border-radius: 10px; font-size: 13px; line-height: 1.55; color: #52606d;">
                ${noteHtml}
              </div>
              ` : ''}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td class="content-padding" style="padding: 24px 40px 28px 40px;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="border-top: 1px solid ${HAIRLINE};">
                <tr>
                  <td style="padding-top: 20px; font-size: 12px; line-height: 1.7; color: ${MUTED};">
                    <strong style="color: ${NAVY};">Model Universe</strong><br>
                    Hotline <a href="tel:${SHOP_PHONE}" style="color: ${INK}; font-weight: 600; text-decoration: none;">${SHOP_PHONE}</a>
                    &nbsp;·&nbsp; <a href="mailto:${SHOP_EMAIL}" style="color: ${INK}; text-decoration: none;">${SHOP_EMAIL}</a><br>
                    ${SHOP_ADDRESS}
                  </td>
                </tr>
                <tr>
                  <td style="padding-top: 12px; font-size: 11px; line-height: 1.5; color: #9aa5b1;">
                    Email tự động từ Model Universe cho giao dịch và tài khoản của bạn. Không chia sẻ mã xác thực hoặc mật khẩu cho bất kỳ ai.
                  </td>
                </tr>
              </table>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

// A panel of label / value rows separated by hairlines. Highlighted values are navy and bold.
export function detailRowsHtml(rows: ServiceDetailRow[], highlight = NAVY): string {
  if (!rows.length) return '';
  return `
    <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin: 8px 0 16px 0; background-color: ${PANEL}; border-radius: 12px;">
      ${rows
        .map(
          (row, index) => `
      <tr>
        <td style="padding: 12px 0 12px 18px; ${index ? `border-top: 1px solid ${HAIRLINE};` : ''} font-size: 13px; line-height: 1.5; color: ${MUTED}; width: 42%;" valign="top">${row.label}</td>
        <td align="right" style="padding: 12px 18px 12px 12px; ${index ? `border-top: 1px solid ${HAIRLINE};` : ''} font-size: 14px; line-height: 1.5; color: ${row.isHighlight ? highlight : INK}; font-weight: ${row.isHighlight ? '700' : '500'};" valign="top">${row.value}</td>
      </tr>`,
        )
        .join('')}
    </table>`;
}

// For text people typed (a staff reason, a product name) that goes inside an email's HTML.
export const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const paragraph = (html: string) => `<p style="font-size: 15px; line-height: 1.65; color: ${INK}; margin: 0 0 16px 0;">${html}</p>`;
const sectionLabel = (text: string) =>
  `<div style="margin: 20px 0 8px 0; font-size: 13px; font-weight: 600; color: ${MUTED};">${text}</div>`;

/**
 * 1. Restock Notification Email (Thông báo hàng về)
 */
export function renderRestockAlertEmail(data: {
  productName: string;
  stock: number;
  productUrl: string;
  priceVnd?: number;
  imageUrl?: string;
}): string {
  // Staff type the product name and image address, so both are escaped before they go into the HTML.
  const productName = escapeHtml(data.productName);
  // An uploaded image is stored as a path on the shop's site; an email needs the full address.
  const imageAddress = data.imageUrl?.startsWith('/') && !data.imageUrl.startsWith('//') ? `${baseUrl()}${data.imageUrl}` : data.imageUrl;
  const imageUrl = imageAddress && /^https?:\/\//i.test(imageAddress) ? escapeHtml(imageAddress) : '';
  const contentHtml = `
    <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin: 0 0 16px 0; background-color: ${PANEL}; border-radius: 12px;">
      <tr>
        ${imageUrl ? `
        <td width="96" valign="top" style="padding: 16px 0 16px 16px;">
          <img src="${imageUrl}" alt="" width="96" style="display: block; width: 96px; border-radius: 8px;">
        </td>` : ''}
        <td valign="top" style="padding: 16px 18px;">
          <div style="font-size: 16px; font-weight: 600; line-height: 1.4; color: ${NAVY};">${productName}</div>
          ${data.priceVnd ? `<div style="margin-top: 6px; font-size: 15px; font-weight: 700; color: ${INK};">${vndText(data.priceVnd)}</div>` : ''}
          <div style="margin-top: 10px;"><span style="display: inline-block; padding: 3px 10px; font-size: 12px; font-weight: 600; color: ${TONES.success.ink}; background-color: ${TONES.success.soft}; border-radius: 999px;">Còn ${data.stock} sản phẩm</span></div>
        </td>
      </tr>
    </table>
    ${paragraph('Mỗi đợt hàng có số lượng giới hạn, bạn đặt sớm để giữ được mẫu mình thích.')}
  `;

  return wrapMasterEmailTemplate({
    preheader: `${productName} đã có hàng trở lại tại Model Universe`,
    badge: 'Hàng mới về',
    title: 'Mẫu bạn theo dõi đã có hàng',
    contentHtml,
    tone: 'success',
    actionButton: {
      text: 'Xem và đặt mua',
      url: data.productUrl,
    },
    noteHtml: 'Đăng ký nhận thông báo không giữ hàng cho bạn. Sản phẩm được phân bổ theo thứ tự đặt hàng thành công.',
  });
}

export interface OrderEmailItem {
  name: string;
  quantity: number;
  // What the customer paid per unit (the member or sale price when one applied).
  unitPrice: number;
  // The list price per unit, struck next to the paid price when higher (as the shop shows prices).
  listUnitPrice?: number | null;
}

export interface OrderEmailMoney {
  subtotalVnd?: number;
  discountVnd?: number;
  shippingFeeVnd?: number;
  shippingDiscountVnd?: number;
  totalVnd: number;
  paidVnd?: number;
}

// The items and the money of an order: one row per item, then subtotal, discounts, shipping, the total and, when
// something was paid, what was paid and what is left.
export function orderItemsHtml(items: OrderEmailItem[], money: OrderEmailMoney): string {
  const itemRows = items
    .map(
      (item, index) => `
      <tr>
        <td style="padding: 14px 0 14px 18px; ${index ? `border-top: 1px solid ${HAIRLINE};` : ''}" valign="top">
          <div style="font-size: 14px; font-weight: 600; line-height: 1.45; color: ${INK};">${item.name}</div>
          <div style="margin-top: 3px; font-size: 13px; color: ${MUTED};">${item.quantity} × ${vndText(item.unitPrice)}</div>
        </td>
        <td align="right" style="padding: 14px 18px 14px 12px; ${index ? `border-top: 1px solid ${HAIRLINE};` : ''} font-size: 14px; font-weight: 600; color: ${INK}; white-space: nowrap;" valign="top">${vndText(item.unitPrice * item.quantity)}${
          item.listUnitPrice && item.listUnitPrice > item.unitPrice
            ? `<div style="margin-top: 3px; font-size: 12px; font-weight: 500; color: ${MUTED}; text-decoration: line-through;">${vndText(item.listUnitPrice * item.quantity)}</div>`
            : ''
        }</td>
      </tr>`,
    )
    .join('');
  const line = (label: string, value: string, color = INK, weight = 500) => `
      <tr>
        <td style="padding: 4px 0 4px 18px; font-size: 14px; color: ${MUTED};">${label}</td>
        <td align="right" style="padding: 4px 18px 4px 12px; font-size: 14px; color: ${color}; font-weight: ${weight}; white-space: nowrap;">${value}</td>
      </tr>`;
  const subtotal = money.subtotalVnd ?? items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const paid = money.paidVnd ?? 0;
  const left = Math.max(0, money.totalVnd - paid);
  return `
    <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin: 8px 0 16px 0; background-color: ${PANEL}; border-radius: 12px;">
      ${itemRows}
      <tr><td colspan="2" style="padding: 0 18px;"><div style="border-top: 1px solid ${HAIRLINE}; height: 10px; line-height: 10px; font-size: 0;">&nbsp;</div></td></tr>
      ${line('Tạm tính', vndText(subtotal))}
      ${money.discountVnd ? line('Giảm giá', `−${vndText(money.discountVnd)}`, TONES.success.ink) : ''}
      ${money.shippingFeeVnd ? line('Phí giao hàng', vndText(money.shippingFeeVnd)) : ''}
      ${money.shippingDiscountVnd ? line('Ưu đãi phí giao', `−${vndText(money.shippingDiscountVnd)}`, TONES.success.ink) : ''}
      <tr>
        <td style="padding: 12px 0 4px 18px; font-size: 15px; font-weight: 700; color: ${NAVY};">Tổng cộng</td>
        <td align="right" class="mu-amount" style="padding: 12px 18px 4px 12px; font-size: 22px; font-weight: 700; color: ${NAVY}; white-space: nowrap;">${vndText(money.totalVnd)}</td>
      </tr>
      ${paid > 0 ? line('Đã thanh toán', vndText(paid), TONES.success.ink, 600) : ''}
      ${paid > 0 ? line(left > 0 ? 'Còn lại' : 'Còn lại', vndText(left), left > 0 ? INK : TONES.success.ink, 700) : ''}
      <tr><td colspan="2" style="height: 12px; line-height: 12px; font-size: 0;">&nbsp;</td></tr>
    </table>`;
}

// A one-line status strip (coloured dot + text) for the payment state of an order.
export function statusStripHtml(tone: EmailTone, html: string): string {
  const t = TONES[tone];
  return `
    <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin: 0 0 16px 0; background-color: ${t.soft}; border-radius: 12px;">
      <tr>
        <td width="20" valign="top" style="padding: 15px 0 14px 16px;"><div style="width: 10px; height: 10px; border-radius: 5px; background-color: ${t.main}; font-size: 0; line-height: 0;">&nbsp;</div></td>
        <td style="padding: 12px 16px 12px 10px; font-size: 14px; line-height: 1.5; color: ${t.ink};">${html}</td>
      </tr>
    </table>`;
}

/**
 * 2. Order Confirmation Email (Xác nhận đơn hàng)
 */
export function renderOrderConfirmationEmail(data: {
  orderId: number;
  orderCode: string;
  customerName: string;
  totalVnd: number;
  paymentMethod: string;
  shippingAddress: string;
  items?: OrderEmailItem[];
  orderUrl: string;
  placedAt?: Date;
  money?: Omit<OrderEmailMoney, 'totalVnd'>;
}): string {
  const paid = data.money?.paidVnd ?? 0;
  const left = Math.max(0, data.totalVnd - paid);
  const strip =
    paid >= data.totalVnd && paid > 0
      ? statusStripHtml('success', `<strong>Đã thanh toán đủ ${vndText(paid)}</strong>. Bạn không cần trả thêm khi nhận hàng.`)
      : paid > 0
        ? statusStripHtml('success', `<strong>Đã nhận cọc ${vndText(paid)}</strong>. Còn lại ${vndText(left)} thanh toán khi nhận hàng.`)
        : statusStripHtml('warning', `Thanh toán <strong>${vndText(data.totalVnd)}</strong> khi nhận hàng.`);
  const placedAt = data.placedAt
    ? data.placedAt.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' })
    : null;
  const contentHtml = `
    ${paragraph(`Xin chào <strong>${data.customerName}</strong>, cảm ơn bạn đã đặt hàng tại Model Universe. Shop đang chuẩn bị đơn của bạn.`)}
    ${strip}
    ${detailRowsHtml([
      { label: 'Mã đơn hàng', value: `#${data.orderCode}`, isHighlight: true },
      ...(placedAt ? [{ label: 'Thời gian đặt', value: placedAt }] : []),
      { label: 'Hình thức nhận', value: data.paymentMethod },
      { label: 'Địa chỉ', value: data.shippingAddress },
    ])}
    ${data.items && data.items.length ? `${sectionLabel(`Sản phẩm (${data.items.reduce((sum, item) => sum + item.quantity, 0)})`)}${orderItemsHtml(data.items, { ...data.money, totalVnd: data.totalVnd })}` : ''}
  `;

  return wrapMasterEmailTemplate({
    preheader: `Đơn #${data.orderCode} đã được ghi nhận. Tổng cộng ${data.totalVnd.toLocaleString('vi-VN')} ₫.`,
    badge: 'Đơn hàng mới',
    title: 'Đặt hàng thành công',
    subtitle: `Đơn hàng #${data.orderCode} đã được ghi nhận.`,
    contentHtml,
    tone: 'success',
    actionButton: {
      text: 'Xem đơn hàng',
      url: data.orderUrl,
    },
    noteHtml: 'Theo dõi tiến độ chuẩn bị và mã vận đơn tại mục <strong>Đơn mua</strong> trong tài khoản của bạn.',
  });
}

/**
 * Payment receipt (Biên lai thanh toán): one per payment the shop records on an order.
 */
export function renderPaymentReceiptEmail(data: {
  receiptNo: string;
  orderCode: string;
  customerName: string;
  paidAt: Date;
  method: string;
  reference?: string | null;
  amountVnd: number;
  purpose: string;
  orderTotalVnd: number;
  paidToDateVnd: number;
  items?: OrderEmailItem[];
  money?: Omit<OrderEmailMoney, 'totalVnd' | 'paidVnd'>;
  orderUrl: string;
}): string {
  const left = Math.max(0, data.orderTotalVnd - data.paidToDateVnd);
  const when = data.paidAt.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });
  const dashed = `border-top: 2px dashed ${HAIRLINE};`;
  const contentHtml = `
    ${paragraph(`Xin chào <strong>${data.customerName}</strong>, Model Universe đã nhận khoản thanh toán của bạn cho đơn <strong>#${data.orderCode}</strong>.`)}
    <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin: 8px 0 16px 0; border: 1px solid ${HAIRLINE}; border-radius: 14px;">
      <tr>
        <td style="padding: 18px 20px 6px 20px; font-size: 12px; font-weight: 600; letter-spacing: 0.4px; color: ${MUTED};">BIÊN LAI THANH TOÁN</td>
        <td align="right" style="padding: 18px 20px 6px 12px; font-size: 13px; font-family: 'SFMono-Regular', Consolas, Menlo, monospace; color: ${INK};">${data.receiptNo}</td>
      </tr>
      <tr>
        <td colspan="2" align="center" style="padding: 14px 20px 4px 20px; font-size: 13px; color: ${MUTED};">Số tiền đã nhận</td>
      </tr>
      <tr>
        <td colspan="2" align="center" class="mu-amount" style="padding: 0 20px 6px 20px; font-size: 34px; font-weight: 700; color: ${TONES.success.ink};">${vndText(data.amountVnd)}</td>
      </tr>
      <tr>
        <td colspan="2" align="center" style="padding: 0 20px 18px 20px; font-size: 13px; color: ${MUTED};">${data.purpose}</td>
      </tr>
      ${[
        ['Thời gian', when],
        ['Phương thức', data.method],
        ...(data.reference ? [['Mã giao dịch', `<span style="font-family: 'SFMono-Regular', Consolas, Menlo, monospace;">${data.reference}</span>`]] : []),
        ['Đơn hàng', `#${data.orderCode}`],
      ]
        .map(
          ([label, value], index) => `
      <tr>
        <td style="padding: 10px 0 10px 20px; ${index === 0 ? dashed : ''} font-size: 13px; color: ${MUTED};">${label}</td>
        <td align="right" style="padding: 10px 20px 10px 12px; ${index === 0 ? dashed : ''} font-size: 14px; font-weight: 500; color: ${INK};">${value}</td>
      </tr>`,
        )
        .join('')}
      <tr>
        <td style="padding: 12px 0 6px 20px; ${dashed} font-size: 13px; color: ${MUTED};">Giá trị đơn</td>
        <td align="right" style="padding: 12px 20px 6px 12px; ${dashed} font-size: 14px; color: ${INK};">${vndText(data.orderTotalVnd)}</td>
      </tr>
      <tr>
        <td style="padding: 6px 0 6px 20px; font-size: 13px; color: ${MUTED};">Đã thanh toán đến nay</td>
        <td align="right" style="padding: 6px 20px 6px 12px; font-size: 14px; font-weight: 600; color: ${TONES.success.ink};">${vndText(data.paidToDateVnd)}</td>
      </tr>
      <tr>
        <td style="padding: 6px 0 18px 20px; font-size: 14px; font-weight: 700; color: ${NAVY};">Còn lại</td>
        <td align="right" style="padding: 6px 20px 18px 12px; font-size: 16px; font-weight: 700; color: ${NAVY};">${left > 0 ? vndText(left) : 'Đã thanh toán đủ'}</td>
      </tr>
    </table>
    ${data.items && data.items.length ? `${sectionLabel('Sản phẩm trong đơn')}${orderItemsHtml(data.items, { ...data.money, totalVnd: data.orderTotalVnd })}` : ''}
  `;
  return wrapMasterEmailTemplate({
    preheader: `Biên lai ${data.receiptNo}: đã nhận ${data.amountVnd.toLocaleString('vi-VN')} ₫ cho đơn #${data.orderCode}.`,
    badge: 'Biên lai thanh toán',
    title: 'Thanh toán thành công',
    subtitle: `Đã nhận ${vndText(data.amountVnd)} cho đơn #${data.orderCode}.`,
    contentHtml,
    tone: 'success',
    actionButton: { text: 'Xem đơn hàng', url: data.orderUrl },
    noteHtml:
      'Biên lai này xác nhận Model Universe đã nhận tiền, không thay thế hoá đơn GTGT. Cần hoá đơn, bạn trả lời email này kèm thông tin xuất hoá đơn.',
  });
}

/**
 * 3. Shipment Tracking Email (Mã vận đơn & Vận chuyển)
 */
export function renderShipmentEmail(data: {
  orderCode: string;
  customerName: string;
  carrierName: string;
  trackingNumber: string;
  trackingUrl: string;
  codAmountVnd?: number;
  orderUrl: string;
}): string {
  const contentHtml = `
    ${paragraph(`Xin chào <strong>${data.customerName}</strong>, kiện hàng của đơn <strong>#${data.orderCode}</strong> đã được đóng gói và bàn giao cho ${data.carrierName}.`)}
    ${detailRowsHtml(
      [
        { label: 'Đơn vị vận chuyển', value: data.carrierName },
        { label: 'Mã vận đơn', value: `<span style="font-family: 'SFMono-Regular', Consolas, Menlo, monospace;">${data.trackingNumber}</span>`, isHighlight: true },
        ...(data.codAmountVnd !== undefined && data.codAmountVnd > 0 ? [{ label: 'Thu hộ khi nhận (COD)', value: vndText(data.codAmountVnd), isHighlight: true }] : []),
      ],
      TONES.info.ink,
    )}
  `;

  return wrapMasterEmailTemplate({
    preheader: `Đơn #${data.orderCode} đã xuất kho, mã vận đơn ${data.trackingNumber}`,
    badge: 'Đang vận chuyển',
    title: 'Kiện hàng đang trên đường đến bạn',
    subtitle: `${data.carrierName} đang giao đơn #${data.orderCode}.`,
    contentHtml,
    tone: 'info',
    actionButton: {
      text: 'Theo dõi hành trình',
      url: data.trackingUrl || data.orderUrl,
    },
    noteHtml: `Kiểm tra kỹ kiện hàng và mã vận đơn khi nhận. Có vấn đề, gọi ngay hotline ${SHOP_PHONE}.`,
  });
}

/**
 * 4. Registration OTP Email (Mã xác thực đăng ký)
 */
export function renderOtpEmail(data: {
  otp: string;
  ttlMinutes: number;
  email: string;
}): string {
  const contentHtml = `
    ${paragraph(`Nhập mã dưới đây để hoàn tất đăng ký tài khoản cho <strong>${data.email}</strong>.`)}
    <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin: 8px 0 16px 0; background-color: ${PANEL}; border-radius: 12px;">
      <tr>
        <td align="center" style="padding: 24px 16px 8px 16px; font-size: 13px; color: ${MUTED};">Mã xác thực</td>
      </tr>
      <tr>
        <td align="center" style="padding: 0 16px 6px 16px; font-size: 34px; font-weight: 700; letter-spacing: 10px; color: ${NAVY}; font-family: 'SFMono-Regular', Consolas, Menlo, monospace;">${data.otp}</td>
      </tr>
      <tr>
        <td align="center" style="padding: 0 16px 22px 16px; font-size: 13px; color: ${MUTED};">Hiệu lực trong ${data.ttlMinutes} phút</td>
      </tr>
    </table>
    ${paragraph('Nếu bạn không yêu cầu đăng ký, hãy bỏ qua email này. Tài khoản sẽ không được tạo khi chưa nhập mã.')}
  `;

  return wrapMasterEmailTemplate({
    preheader: `Mã xác thực Model Universe của bạn là ${data.otp}`,
    badge: 'Bảo mật tài khoản',
    title: 'Xác thực tài khoản',
    contentHtml,
    tone: 'brand',
    noteHtml: 'Không chia sẻ mã này với bất kỳ ai, kể cả người tự xưng là nhân viên Model Universe.',
  });
}

/**
 * 5. Password Reset Email (Đặt lại mật khẩu)
 */
export function renderPasswordResetEmail(data: {
  resetUrl: string;
  ttlMinutes: number;
  email: string;
}): string {
  const contentHtml = paragraph(
    `Shop nhận được yêu cầu đặt lại mật khẩu cho tài khoản <strong>${data.email}</strong>. Nhấn nút bên dưới để đặt mật khẩu mới.`,
  );

  return wrapMasterEmailTemplate({
    preheader: 'Yêu cầu đặt lại mật khẩu Model Universe',
    badge: 'Khôi phục tài khoản',
    title: 'Đặt lại mật khẩu',
    subtitle: `Liên kết có hiệu lực trong ${data.ttlMinutes} phút.`,
    contentHtml,
    tone: 'brand',
    actionButton: {
      text: 'Đặt lại mật khẩu',
      url: data.resetUrl,
    },
    noteHtml: 'Nếu không phải bạn yêu cầu, hãy bỏ qua email này. Mật khẩu hiện tại vẫn giữ nguyên.',
  });
}

/**
 * 6. Auto Formatted Email (Wrap plain text into modern layout automatically)
 */
export function renderAutoFormattedEmail(subject: string, text: string): string {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  
  const narrativeLines: string[] = [];
  const detailRows: ServiceDetailRow[] = [];
  let extractedActionUrl: string | undefined;
  let extractedActionText: string | undefined;
  const securityNotes: string[] = [];

  // Determine badge by topic
  const lowerSub = (subject + ' ' + text).toLowerCase();
  let badge = 'Thông báo';
  if (lowerSub.includes('cầm cố') || lowerSub.includes('hợp đồng cầm') || lowerSub.includes('pawn')) {
    badge = 'Hồ sơ Cầm cố';
  } else if (lowerSub.includes('giữ hàng') || lowerSub.includes('reservation')) {
    badge = 'Đặt giữ hàng';
  } else if (lowerSub.includes('thu mua') || lowerSub.includes('định giá') || lowerSub.includes('buyback')) {
    badge = 'Thu mua mô hình';
  } else if (lowerSub.includes('vận đơn') || lowerSub.includes('vận chuyển') || lowerSub.includes('giao hàng') || lowerSub.includes('shipment')) {
    badge = 'Vận chuyển';
  } else if (lowerSub.includes('đơn hàng') || lowerSub.includes('order')) {
    badge = 'Đơn hàng';
  } else if (lowerSub.includes('điểm thưởng') || lowerSub.includes('tích luỹ') || lowerSub.includes('loyalty')) {
    badge = 'Điểm tích luỹ';
  } else if (lowerSub.includes('ưu đãi') || lowerSub.includes('voucher') || lowerSub.includes('coupon')) {
    badge = 'Ưu đãi';
  } else if (lowerSub.includes('cảnh báo') || lowerSub.includes('quản trị') || lowerSub.includes('admin')) {
    badge = 'Cảnh báo Quản trị';
  }

  for (const line of lines) {
    // 1. Check for URL
    const urlMatch = line.match(/https?:\/\/[^\s]+/);
    if (urlMatch) {
      extractedActionUrl = urlMatch[0];
      const textBeforeUrl = line.replace(urlMatch[0], '').replace(/^[-•\s:–]+|[-•\s:–]+$/g, '').trim();
      if (textBeforeUrl.length > 3 && textBeforeUrl.length < 80) {
        extractedActionText = textBeforeUrl;
      }
      continue;
    }

    // 2. Check for security / confidential notes
    if (
      line.includes('Không chia sẻ') ||
      line.includes('mật khẩu') ||
      line.includes('mã OTP') ||
      line.includes('chuyển tiền') ||
      line.includes('bảo mật tài sản') ||
      line.includes('tuyệt đối không')
    ) {
      securityNotes.push(line);
      continue;
    }

    // 3. Check for key: value
    const colonIdx = line.indexOf(':');
    if (colonIdx > 0 && colonIdx < 40 && !line.startsWith('http')) {
      const key = line.substring(0, colonIdx).replace(/^[-•\s]+/, '').trim();
      const val = line.substring(colonIdx + 1).trim();
      if (key && val) {
        detailRows.push({
          label: key,
          value: val,
          isHighlight: key.toLowerCase().includes('mã') || key.toLowerCase().includes('tổng') || key.toLowerCase().includes('tiền') || key.toLowerCase().includes('điểm'),
        });
        continue;
      }
    }

    // 4. Narrative line
    narrativeLines.push(line);
  }

  const contentParts: string[] = [];
  if (narrativeLines.length > 0) contentParts.push(paragraph(narrativeLines.join('<br>')));
  if (detailRows.length > 0) contentParts.push(detailRowsHtml(detailRows));

  const noteHtml = securityNotes.length > 0
    ? securityNotes.join(' ')
    : 'Lưu ý: Đăng nhập vào tài khoản Model Universe để xem toàn bộ thông tin chi tiết và tiến trình xử lý. Tuyệt đối không chia sẻ mật khẩu hoặc OTP.';

  return wrapMasterEmailTemplate({
    preheader: subject,
    badge,
    title: subject,
    contentHtml: contentParts.join(''),
    actionButton: extractedActionUrl ? {
      text: extractedActionText || 'Xem chi tiết tại Model Universe',
      url: extractedActionUrl,
    } : undefined,
    noteHtml,
  });
}

export interface ServiceDetailRow {
  label: string;
  value: string;
  isHighlight?: boolean;
}

export interface ServiceNoticeOptions {
  badge: string;
  title: string;
  subtitle?: string;
  preheader?: string;
  message?: string;
  details?: ServiceDetailRow[];
  actionButton?: {
    text: string;
    url: string;
  };
  note?: string;
  tone?: EmailTone;
}

/**
 * 7. Service Notice Email (Hợp đồng, Dịch vụ, Cầm đồ, Giữ hàng, Thu mua)
 */
export function renderServiceNoticeEmail(opts: ServiceNoticeOptions): string {
  const contentHtml = `
    ${opts.message ? paragraph(opts.message.replace(/\n/g, '<br>')) : ''}
    ${detailRowsHtml(opts.details ?? [])}
  `;

  return wrapMasterEmailTemplate({
    preheader: opts.preheader || opts.title,
    badge: opts.badge,
    title: opts.title,
    subtitle: opts.subtitle,
    contentHtml,
    tone: opts.tone,
    actionButton: opts.actionButton,
    noteHtml: opts.note || 'Đăng nhập tài khoản Model Universe để xem đầy đủ chi tiết và tiến trình xử lý. Không chia sẻ mật khẩu hoặc OTP.',
  });
}

/**
 * 8. Pawn Contract Specific Notice (Cầm cố)
 */
export function renderPawnNoticeEmail(opts: {
  contractId: number;
  title: string;
  subtitle?: string;
  statusText?: string;
  details?: ServiceDetailRow[];
  message?: string;
  actionUrl?: string;
  note?: string;
}): string {
  const defaultDetails: ServiceDetailRow[] = [
    { label: 'Mã hợp đồng', value: `#${opts.contractId}`, isHighlight: true },
    ...(opts.statusText ? [{ label: 'Trạng thái', value: opts.statusText }] : []),
    ...(opts.details || []),
  ];

  return renderServiceNoticeEmail({
    badge: 'Hồ sơ Cầm cố',
    title: opts.title,
    subtitle: opts.subtitle || `Cập nhật thông tin cho hợp đồng cầm cố #${opts.contractId}.`,
    preheader: opts.title,
    message: opts.message || 'Hồ sơ cầm cố của bạn vừa có cập nhật mới từ hệ thống Model Universe. Bạn vui lòng kiểm tra thông tin dưới đây:',
    details: defaultDetails,
    actionButton: {
      text: 'Xem chi tiết hợp đồng',
      url: opts.actionUrl || `${baseUrl()}/vi/user-profile?section=inbox`,
    },
    note: opts.note || 'Hồ sơ cầm cố tuân thủ chính sách bảo mật tài sản tuyệt đối. Cần hỗ trợ khẩn cấp, vui lòng liên hệ hotline 0373725104.',
  });
}

/**
 * 9. Reservation Notice (Đặt giữ hàng)
 */
export function renderReservationNoticeEmail(opts: {
  reservationId: number;
  title: string;
  subtitle?: string;
  details?: ServiceDetailRow[];
  message?: string;
  actionUrl?: string;
  note?: string;
}): string {
  const defaultDetails: ServiceDetailRow[] = [
    { label: 'Mã đơn giữ hàng', value: `#${opts.reservationId}`, isHighlight: true },
    ...(opts.details || []),
  ];

  return renderServiceNoticeEmail({
    badge: 'Đặt giữ hàng',
    title: opts.title,
    subtitle: opts.subtitle || `Cập nhật trạng thái cho suất giữ hàng #${opts.reservationId}.`,
    preheader: opts.title,
    message: opts.message || 'Suất giữ hàng của bạn vừa có thông báo mới từ Model Universe:',
    details: defaultDetails,
    actionButton: {
      text: 'Xem chi tiết giữ hàng',
      url: opts.actionUrl || `${baseUrl()}/vi/reservations`,
    },
    note: opts.note || 'Suất giữ hàng được bảo lưu trong thời gian quy định theo chính sách cọc. Vui lòng hoàn tất thanh toán đúng hạn để nhận mô hình.',
  });
}

/**
 * 10. Buyback Notice (Thu mua & Định giá)
 */
export function renderBuybackNoticeEmail(opts: {
  code: string;
  title: string;
  subtitle?: string;
  details?: ServiceDetailRow[];
  message?: string;
  actionUrl?: string;
  note?: string;
}): string {
  const defaultDetails: ServiceDetailRow[] = [
    { label: 'Mã yêu cầu thu mua', value: opts.code, isHighlight: true },
    ...(opts.details || []),
  ];

  return renderServiceNoticeEmail({
    badge: 'Thu mua mô hình',
    title: opts.title,
    subtitle: opts.subtitle || `Tiến trình xử lý yêu cầu thu mua ${opts.code}.`,
    preheader: opts.title,
    message: opts.message,
    details: defaultDetails,
    actionButton: {
      text: 'Xem tiến trình thu mua',
      url: opts.actionUrl || `${baseUrl()}/vi/services/sell`,
    },
    note: opts.note || 'Quy trình kiểm định và định giá mô hình được thực hiện minh bạch qua camera giám sát và biên bản đối chiếu chi tiết.',
  });
}

/**
 * 11. Voucher Notice (Ưu đãi & Voucher)
 */
export function renderVoucherNoticeEmail(opts: {
  customerName: string;
  code: string;
  description: string;
  expireAt: string;
  actionUrl?: string;
}): string {
  return renderServiceNoticeEmail({
    badge: 'Ưu đãi dành riêng',
    tone: 'warning',
    title: 'Mã ưu đãi của bạn sắp hết hạn',
    subtitle: `Xin chào ${opts.customerName}, đừng bỏ lỡ ưu đãi đặc biệt này.`,
    preheader: `Mã ưu đãi ${opts.code} sắp hết hạn - Model Universe`,
    message: `Bạn đang có mã ưu đãi <strong>${opts.code}</strong> trong ví tài khoản nhưng chưa sử dụng. Hãy chọn ngay các mẫu Gunpla và Mecha yêu thích trước khi mã hết hạn!`,
    details: [
      { label: 'Mã ưu đãi', value: opts.code, isHighlight: true },
      { label: 'Giá trị ưu đãi', value: opts.description },
      { label: 'Thời hạn áp dụng', value: opts.expireAt },
    ],
    actionButton: {
      text: 'Khám phá mô hình & Áp dụng ngay',
      url: opts.actionUrl || `${baseUrl()}/vi/cua-hang`,
    },
    note: 'Mã ưu đãi có thể kết hợp cùng quyền lợi hạng thành viên theo quy chế v6.2 của Model Universe.',
  });
}

/**
 * 12. Order Cancelled Notice (Huỷ đơn hàng & Hoàn tiền)
 */
export function renderOrderCancelledEmail(opts: {
  orderCode: string;
  reasonText: string;
  feeVnd: number;
  refundVnd: number;
  prepaidVnd: number;
  orderUrl?: string;
  // The shop cannot refund the paying account by itself: the customer names the account in the order.
  askForAccount?: boolean;
}): string {
  const details: ServiceDetailRow[] = [
    { label: 'Mã đơn hàng', value: `#${opts.orderCode}`, isHighlight: true },
    { label: 'Lý do huỷ', value: opts.reasonText },
    { label: 'Đã thanh toán', value: `${opts.prepaidVnd.toLocaleString('vi-VN')} ₫` },
  ];

  if (opts.feeVnd > 0) {
    details.push({ label: 'Phí giữ cọc theo quy định', value: `${opts.feeVnd.toLocaleString('vi-VN')} ₫` });
  }

  if (opts.refundVnd > 0) {
    details.push({ label: 'Khoản tiền hoàn trả', value: `${opts.refundVnd.toLocaleString('vi-VN')} ₫`, isHighlight: true });
  }

  return renderServiceNoticeEmail({
    badge: 'Huỷ đơn hàng',
    tone: 'danger',
    title: `Đơn hàng #${opts.orderCode} đã được huỷ`,
    subtitle: 'Thông báo xác nhận huỷ đơn và đối soát hoàn tiền.',
    preheader: `Đơn hàng #${opts.orderCode} đã được huỷ - Model Universe`,
    message: opts.refundVnd > 0
      ? opts.askForAccount
        ? `Đơn hàng #${opts.orderCode} của bạn đã được huỷ thành công. Để nhận lại ${opts.refundVnd.toLocaleString('vi-VN')} ₫, mở đơn hàng trong tài khoản và gửi <strong>Yêu cầu hoàn tiền</strong> kèm số tài khoản nhận tiền. Shop duyệt và chuyển khoản sau khi nhận yêu cầu.`
        : `Đơn hàng #${opts.orderCode} của bạn đã được huỷ thành công. Khoản tiền hoàn trả ${opts.refundVnd.toLocaleString('vi-VN')} ₫ đang được kế toán đối soát và hoàn tiền về tài khoản ngân hàng của bạn.`
      : `Đơn hàng #${opts.orderCode} của bạn đã được huỷ thành công theo yêu cầu.`,
    details,
    actionButton: {
      text: 'Xem chi tiết đơn hàng',
      url: opts.orderUrl || `${baseUrl()}/vi/user-profile?section=orders`,
    },
    note: 'Mọi thắc mắc về đối soát và thời gian nhận tiền hoàn, vui lòng phản hồi email này hoặc liên hệ hotline 0373725104.',
  });
}

/**
 * 13. Loyalty Reward Email (Điểm thưởng thành viên)
 */
export function renderLoyaltyRewardEmail(opts: {
  customerName?: string;
  points: number;
  reason: string;
  orderId?: number;
  balance?: number;
  actionUrl?: string;
}): string {
  const details: ServiceDetailRow[] = [
    { label: 'Điểm thưởng nhận được', value: `+${opts.points.toLocaleString('vi-VN')} điểm`, isHighlight: true },
    { label: 'Nội dung tích luỹ', value: opts.reason },
    ...(opts.orderId ? [{ label: 'Mã đơn hàng liên kết', value: `#${opts.orderId}` }] : []),
    ...(opts.balance !== undefined ? [{ label: 'Tổng điểm khả dụng', value: `${opts.balance.toLocaleString('vi-VN')} điểm`, isHighlight: true }] : []),
  ];

  return renderServiceNoticeEmail({
    badge: 'Điểm tích luỹ',
    tone: 'success',
    title: 'Bạn vừa nhận được điểm thưởng thành viên',
    subtitle: opts.customerName ? `Xin chào ${opts.customerName}, tài khoản của bạn vừa được cộng điểm tích luỹ.` : 'Tài khoản của bạn vừa được cộng điểm tích luỹ.',
    preheader: `+${opts.points} điểm thưởng thành viên đã được cộng vào tài khoản Model Universe!`,
    message: 'Cảm ơn bạn đã luôn tin tưởng và đồng hành cùng Model Universe. Hệ thống vừa ghi nhận giao dịch và cộng điểm thưởng vào ví thành viên của bạn:',
    details,
    actionButton: {
      text: 'Xem ví điểm thưởng & Quyền lợi',
      url: opts.actionUrl || `${baseUrl()}/vi/user-profile?section=loyalty`,
    },
    note: 'Điểm thưởng thành viên có thể sử dụng để giảm giá trực tiếp khi đặt hàng tiếp theo hoặc đổi lấy voucher ưu đãi đặc quyền theo chương trình khách hàng thân thiết.',
  });
}

/**
 * 14. Admin Alert Email (Thông báo dành riêng cho Ban Quản trị)
 */
export function renderAdminAlertEmail(opts: {
  title: string;
  content: string;
  severity?: string;
  actionUrl?: string;
}): string {
  const lines = opts.content.split('\n').map((l) => l.trim()).filter(Boolean);
  const narrative: string[] = [];
  const details: ServiceDetailRow[] = [];
  let buttonUrl = opts.actionUrl || `${baseUrl()}/vi/admin`;
  let buttonText = 'Mở trang quản trị Model Universe';
  // Alert text can carry what customers typed (a contact name, a model's name, a condition note): it is escaped,
  // and only a link to this shop's own site can become the button.
  const shopOrigin = (() => {
    try {
      return new URL(baseUrl()).origin;
    } catch {
      return null;
    }
  })();
  const ownLink = (url: string) => {
    try {
      return shopOrigin !== null && new URL(url).origin === shopOrigin;
    } catch {
      return false;
    }
  };

  for (const line of lines) {
    const urlMatch = line.match(/https?:\/\/[^\s]+/);
    if (urlMatch && ownLink(urlMatch[0])) {
      buttonUrl = urlMatch[0];
      const txt = line.replace(urlMatch[0], '').replace(/^[-•\s:–]+|[-•\s:–]+$/g, '').trim();
      if (txt && txt.length < 50) buttonText = escapeHtml(txt);
      continue;
    }
    const colonIdx = line.indexOf(':');
    if (colonIdx > 0 && colonIdx < 35) {
      const key = line.substring(0, colonIdx).replace(/^[-•\s]+/, '').trim();
      const val = line.substring(colonIdx + 1).trim();
      if (key && val) {
        details.push({
          label: escapeHtml(key),
          value: escapeHtml(val),
          isHighlight: key.toLowerCase().includes('mã') || key.toLowerCase().includes('giá') || key.toLowerCase().includes('lỗi') || key.toLowerCase().includes('còn lại'),
        });
        continue;
      }
    }
    narrative.push(escapeHtml(line));
  }

  return renderServiceNoticeEmail({
    badge: opts.severity || 'Cảnh báo Quản trị',
    title: escapeHtml(opts.title),
    subtitle: 'Hệ thống ghi nhận sự kiện nghiệp vụ cần ban quản trị theo dõi.',
    preheader: escapeHtml(opts.title),
    message: narrative.length > 0 ? narrative.join('<br>') : undefined,
    details,
    actionButton: {
      text: buttonText,
      url: buttonUrl,
    },
    note: 'Thông báo nội bộ dành riêng cho ban quản trị Model Universe. Mọi thao tác xử lý cần tuân thủ quy trình kiểm soát rủi ro v6.2.',
  });
}
