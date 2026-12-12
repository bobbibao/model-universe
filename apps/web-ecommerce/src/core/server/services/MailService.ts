import nodemailer, { Transporter } from 'nodemailer';
import { Op, Transaction } from 'sequelize';
import AdminNotificationModel, { NotificationSeverity } from '../database/client/models/AdminNotification.Model';
import UserModel from '../database/internal/models/User.Model';
import { renderOtpEmail, renderAutoFormattedEmail, wrapMasterEmailTemplate } from './mail/EmailTemplate';

const SHOP_NAME = 'Model Universe';
export const NOTIFICATIONS_PER_DAY = 20;
const VN_OFFSET_MS = 7 * 3600_000;

export interface AdminNotice {
  subject: string;
  message: string;
  severity?: NotificationSeverity;
  dedupeKey?: string | null;
}

// Midnight of the instant's day in Vietnam, as an instant.
const vnDayStart = (instant: Date) => {
  const local = new Date(instant.getTime() + VN_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - VN_OFFSET_MS);
};

// Which address a message comes from: order emails (confirmations, shipping, refunds and order alerts) can use their
// own mailbox, e.g. "Model Universe – Đơn hàng <donhang@modeluniverse.vn>" (SMTP_FROM_ORDERS, with SMTP_ORDERS_USER and
// SMTP_ORDERS_PASS when it logs in separately); everything else comes from SMTP_FROM. Replies go to SMTP_REPLY_TO.
export type MailCategory = 'general' | 'orders';

export default class MailService {
  private static transporters = new Map<string, Transporter | null>();

  // Built once per login from SMTP_* env vars; null when SMTP is not configured.
  private static getTransporter(category: MailCategory = 'general'): Transporter | null {
    const own = category === 'orders' && !!process.env.SMTP_ORDERS_USER;
    const key = own ? 'orders' : 'general';
    if (!MailService.transporters.has(key)) {
      const host = process.env.SMTP_HOST;
      const user = own ? process.env.SMTP_ORDERS_USER : process.env.SMTP_USER;
      const pass = own ? process.env.SMTP_ORDERS_PASS : process.env.SMTP_PASS;
      MailService.transporters.set(
        key,
        host
          ? nodemailer.createTransport({
              host,
              port: Number(process.env.SMTP_PORT) || 587,
              secure: Number(process.env.SMTP_PORT) === 465,
              requireTLS: Number(process.env.SMTP_PORT) !== 465,
              connectionTimeout: 15000,
              greetingTimeout: 15000,
              socketTimeout: 20000,
              auth: user ? { user, pass } : undefined,
            })
          : null,
      );
    }
    return MailService.transporters.get(key) ?? null;
  }

  private static sender(category: MailCategory = 'general') {
    const from =
      (category === 'orders' && process.env.SMTP_FROM_ORDERS) || process.env.SMTP_FROM || process.env.SMTP_USER;
    return { from, ...(process.env.SMTP_REPLY_TO ? { replyTo: process.env.SMTP_REPLY_TO } : {}) };
  }

  async sendRegistrationOtp(email: string, otp: string, ttlMinutes: number): Promise<void> {
    const subject = `Mã xác thực đăng ký tài khoản ${SHOP_NAME}`;
    const text = `Mã xác thực của bạn là ${otp}. Mã có hiệu lực trong ${ttlMinutes} phút. Vui lòng không chia sẻ mã này cho bất kỳ ai.`;
    const html = renderOtpEmail({ otp, ttlMinutes, email });
    const transporter = MailService.getTransporter();
    if (!transporter) throw new Error('SMTP is not configured (SMTP_HOST is empty)');
    await transporter.sendMail({
      ...MailService.sender(),
      to: email,
      subject: `[${SHOP_NAME}] ${subject}`,
      text,
      html,
    });
  }

  // Emails every active admin about the agent (protective actions, overspend, the agent's own notices). At most
  // NOTIFICATIONS_PER_DAY a day (Vietnam), and a `dedupeKey` is sent once a day; both are answered, not refused.
  async sendNotification(notice: AdminNotice, transaction?: Transaction, now = new Date()): Promise<string> {
    const since = vnDayStart(now);
    const today = await AdminNotificationModel.findAll({
      where: { createdAt: { [Op.gte]: since } },
      attributes: ['dedupeKey'],
      transaction,
    });
    if (notice.dedupeKey && today.some((row) => row.dedupeKey === notice.dedupeKey)) return 'already sent today';
    if (today.length >= NOTIFICATIONS_PER_DAY) return `not sent: ${NOTIFICATIONS_PER_DAY} notifications today already`;

    const admins = await UserModel.findAll({
      where: { role: 'ADMIN', isActive: true },
      attributes: ['email'],
      transaction,
    });
    const subject = `[${SHOP_NAME}] ${notice.subject}`;
    const html = wrapMasterEmailTemplate({
      preheader: notice.subject,
      badge: notice.severity || 'Admin Alert',
      title: notice.subject,
      contentHtml: `<div style="font-size: 14px; line-height: 1.6; color: #334155; white-space: pre-wrap;">${notice.message}</div>`,
    });
    const transporter = MailService.getTransporter();
    for (const admin of admins) {
      if (!transporter) throw new Error('SMTP is not configured (SMTP_HOST is empty)');
      await transporter.sendMail({
        ...MailService.sender(),
        to: admin.email,
        subject,
        text: notice.message,
        html,
      });
    }
    await AdminNotificationModel.create(
      {
        subject: notice.subject,
        message: notice.message,
        severity: notice.severity ?? 'info',
        dedupeKey: notice.dedupeKey ?? null,
        recipients: admins.length,
      },
      { transaction },
    );
    return `sent to ${admins.length} admin(s)`;
  }

  // Real SMTP delivery for customers; missing configuration always fails explicitly.
  async sendTransactional(
    to: string,
    subject: string,
    text: string,
    html?: string,
    category: MailCategory = 'general',
  ): Promise<string | null> {
    const transporter = MailService.getTransporter(category);
    if (!transporter) throw new Error('SMTP is not configured (SMTP_HOST is empty)');
    const isHtml = text.trim().startsWith('<!DOCTYPE html>') || text.trim().startsWith('<html');
    const formattedHtml = isHtml ? text : (html || renderAutoFormattedEmail(subject, text));
    const info = await transporter.sendMail({
      ...MailService.sender(category),
      to,
      subject: `[${SHOP_NAME}] ${subject}`,
      text: isHtml ? subject : text,
      html: formattedHtml,
    });
    return info.messageId || null;
  }
}
