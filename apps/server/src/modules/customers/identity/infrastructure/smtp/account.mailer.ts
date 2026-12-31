import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type IMailer, MAILER } from '#common/application/mailer.interface.js';
import type { Env } from '#platform/config/env.schema.js';
import { escapeHtml, MUTED, NAVY, PANEL, paragraph, renderEmail } from '#common/application/email-layout.js';
import type { IAccountMailer, MailLocale } from '../../application/accounts/account-mailer.interface.js';

@Injectable()
export class AccountMailer implements IAccountMailer {
  private readonly shopUrl: string;

  constructor(
    @Inject(MAILER) private readonly mailer: IMailer,
    config: ConfigService<Env, true>,
  ) {
    this.shopUrl = config.get('SHOP_PUBLIC_URL', { infer: true });
  }

  sendSignUpCode(email: string, code: string, validMinutes: number): Promise<void> {
    const html = renderEmail(
      {
        preheader: `Mã xác thực Model Universe của bạn là ${code}`,
        badge: 'Bảo mật tài khoản',
        title: 'Xác thực tài khoản',
        contentHtml: `
    ${paragraph(`Nhập mã dưới đây để hoàn tất đăng ký tài khoản cho <strong>${escapeHtml(email)}</strong>.`)}
    <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin: 8px 0 16px 0; background-color: ${PANEL}; border-radius: 12px;">
      <tr>
        <td align="center" style="padding: 24px 16px 8px 16px; font-size: 13px; color: ${MUTED};">Mã xác thực</td>
      </tr>
      <tr>
        <td align="center" style="padding: 0 16px 6px 16px; font-size: 34px; font-weight: 700; letter-spacing: 10px; color: ${NAVY}; font-family: 'SFMono-Regular', Consolas, Menlo, monospace;">${code}</td>
      </tr>
      <tr>
        <td align="center" style="padding: 0 16px 22px 16px; font-size: 13px; color: ${MUTED};">Hiệu lực trong ${validMinutes} phút</td>
      </tr>
    </table>
    ${paragraph('Nếu bạn không yêu cầu đăng ký, hãy bỏ qua email này. Tài khoản sẽ không được tạo khi chưa nhập mã.')}`,
        noteHtml: 'Không chia sẻ mã này với bất kỳ ai, kể cả người tự xưng là nhân viên Model Universe.',
      },
      this.shopUrl,
    );
    const text = `Mã xác thực của bạn là ${code}. Mã có hiệu lực trong ${validMinutes} phút. Vui lòng không chia sẻ mã này cho bất kỳ ai.`;
    return this.send(email, 'Mã xác thực đăng ký tài khoản Model Universe', text, html);
  }

  sendPasswordResetLink(email: string, token: string, validMinutes: number, locale: MailLocale): Promise<void> {
    // After the `#`, so that the token never reaches a server log.
    const url = `${this.shopUrl}/${locale}/auth/reset-password#token=${token}`;
    const html = renderEmail(
      {
        preheader: `Liên kết có hiệu lực trong ${validMinutes} phút. Không phải bạn yêu cầu? Hãy bỏ qua email này.`,
        badge: 'Khôi phục tài khoản',
        title: 'Đặt lại mật khẩu',
        subtitle: `Liên kết có hiệu lực trong ${validMinutes} phút.`,
        contentHtml: paragraph(
          `Shop nhận được yêu cầu đặt lại mật khẩu cho tài khoản <strong>${escapeHtml(email)}</strong>. Nhấn nút bên dưới để đặt mật khẩu mới.`,
        ),
        actionButton: { text: 'Đặt lại mật khẩu', url },
        noteHtml: 'Nếu không phải bạn yêu cầu, hãy bỏ qua email này. Mật khẩu hiện tại vẫn giữ nguyên.',
      },
      this.shopUrl,
    );
    const text = `Bạn vừa yêu cầu đặt lại mật khẩu Model Universe. Mở liên kết sau trong ${validMinutes} phút:\n${url}\n\nNếu không phải bạn yêu cầu, hãy bỏ qua email này. Không chia sẻ liên kết cho người khác.`;
    return this.send(email, 'Đặt lại mật khẩu', text, html);
  }

  private async send(to: string, subject: string, text: string, html: string): Promise<void> {
    await this.mailer.send({ to, subject, text, html });
  }
}
