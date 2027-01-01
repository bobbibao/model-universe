import { SHOP_CONTACT } from '@mu/domain';

const SHOP_TAGLINE = 'Mô hình Gunpla & Mecha Collectibles chính hãng';
const { localPhone: SHOP_PHONE, supportEmail: SHOP_EMAIL } = SHOP_CONTACT;
const SHOP_ADDRESS = '730/126 Đ. Lê Đức Thọ, An Hội Đông, Hồ Chí Minh, Việt Nam';

export const NAVY = '#102a43';
export const INK = '#1f2933';
export const MUTED = '#627d98';
export const PANEL = '#f7f9fb';
export const HAIRLINE = '#e4e9f0';
const GROUND = '#eef2f7';
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

// Mail programs fill the line next to the subject with what follows, which is the name of the shop and the title again.
const PREVIEW_END = '&#847;&zwnj;&nbsp;'.repeat(100);

export interface IEmailContent {
  /** What mail programs show next to the subject, so never the subject again. */
  readonly preheader: string;
  readonly badge: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly contentHtml: string;
  readonly actionButton?: { readonly text: string; readonly url: string };
  readonly noteHtml: string;
}

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
/** For text people typed that goes inside the HTML of an email. */
export const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (character) => ESCAPES[character] ?? '');

export const paragraph = (html: string): string =>
  `<p style="font-size: 15px; line-height: 1.65; color: ${INK}; margin: 0 0 16px 0;">${html}</p>`;

/** The layout of the shop's emails so far: tables and inline styles, for Gmail, Apple Mail and Outlook. */
export const renderEmail = (
  { preheader, badge, title, subtitle, contentHtml, actionButton, noteHtml }: IEmailContent,
  shopUrl: string,
): string => {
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
    ${preheader}${PREVIEW_END}
  </div>

  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: ${GROUND};">
    <tr>
      <td align="center" class="email-outer" style="padding: 24px 12px;">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" class="email-container" style="max-width: 600px; background-color: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid ${HAIRLINE};">
          <tr>
            <td class="content-padding" style="background-color: ${NAVY}; padding: 14px 40px;">
              <a href="${shopUrl}" target="_blank" style="text-decoration: none;">
                <table role="presentation" border="0" cellpadding="0" cellspacing="0">
                  <tr>
                    <td valign="middle" style="padding-right: 12px;">
                      <img src="${shopUrl}/brand/email-logo.png?v=20261213" width="42" height="48" alt="Model Universe" style="display: block; width: 42px; height: 48px; color: #ffffff; font-size: 14px; font-weight: 700;">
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
          <tr><td style="height: 3px; line-height: 3px; font-size: 0; background-color: ${NAVY};">&nbsp;</td></tr>
          <tr>
            <td class="content-padding" style="padding: 24px 40px 0 40px;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center" valign="middle" width="26" height="26" style="width: 26px; height: 26px; border-radius: 13px; background-color: ${NAVY}; color: #ffffff; font-family: Arial, Helvetica, sans-serif; font-size: 14px; font-weight: 700; line-height: 26px; text-align: center;">&#9679;</td>
                  <td valign="middle" style="padding-left: 10px;"><span style="display: inline-block; padding: 4px 10px; font-size: 12px; font-weight: 600; line-height: 1.3; color: ${NAVY}; background-color: #e8eef5; border-radius: 999px;">${badge}</span></td>
                </tr>
              </table>
              <h1 style="margin: 12px 0 0 0; font-size: 21px; font-weight: 700; line-height: 1.35; color: ${NAVY};">${title}</h1>
              ${subtitle ? `<p style="margin: 6px 0 0 0; font-size: 15px; line-height: 1.6; color: #52606d;">${subtitle}</p>` : ''}
            </td>
          </tr>
          <tr>
            <td class="content-padding" style="padding: 18px 40px 4px 40px; font-size: 14px; line-height: 1.6; color: ${INK};">
              ${contentHtml}

              ${
                actionButton
                  ? `
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin: 24px 0 8px 0;">
                <tr>
                  <td align="center">
                    <a href="${actionButton.url}" target="_blank" style="display: inline-block; background-color: ${NAVY}; color: #ffffff; font-size: 15px; font-weight: 600; text-decoration: none; padding: 14px 30px; border-radius: 10px; text-align: center;">${actionButton.text}</a>
                  </td>
                </tr>
              </table>
              `
                  : ''
              }

              <div style="margin: 20px 0 8px 0; padding: 14px 16px; background-color: ${PANEL}; border-radius: 10px; font-size: 13px; line-height: 1.55; color: #52606d;">
                ${noteHtml}
              </div>
            </td>
          </tr>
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
};
