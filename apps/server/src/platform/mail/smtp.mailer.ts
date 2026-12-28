import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import type { IMail, IMailer, Mailbox } from '#common/application/mailer.interface.js';
import type { Env } from '../config/env.schema.js';

/** Encrypted from the first byte; every other port must switch to TLS before it takes the password. */
const TLS_PORT = 465;

@Injectable()
export class SmtpMailer implements IMailer {
  private readonly transporters: Readonly<Record<Mailbox, Transporter>> | null;
  private readonly senders: Readonly<Record<Mailbox, string | undefined>>;
  private readonly replyTo: string | undefined;
  private readonly onlyTo: string | undefined;

  constructor(config: ConfigService<Env, true>) {
    const host = config.get('SMTP_HOST', { infer: true });
    const port = config.get('SMTP_PORT', { infer: true });
    const user = config.get('SMTP_USER', { infer: true });
    const connect = (login: string | undefined, pass: string | undefined) =>
      createTransport({
        host,
        port,
        secure: port === TLS_PORT,
        requireTLS: port !== TLS_PORT,
        connectionTimeout: 15_000,
        greetingTimeout: 15_000,
        socketTimeout: 20_000,
        ...(login && pass && { auth: { user: login, pass } }),
      });
    const ordersUser = config.get('SMTP_ORDERS_USER', { infer: true });
    if (host) {
      const general = connect(user, config.get('SMTP_PASS', { infer: true }));
      const orders = ordersUser ? connect(ordersUser, config.get('SMTP_ORDERS_PASS', { infer: true })) : general;
      this.transporters = { general, orders };
    } else this.transporters = null;
    const from = config.get('SMTP_FROM', { infer: true }) ?? user;
    this.senders = { general: from, orders: config.get('SMTP_FROM_ORDERS', { infer: true }) ?? from };
    this.replyTo = config.get('SMTP_REPLY_TO', { infer: true });
    this.onlyTo = config.get('MAIL_ONLY_TO', { infer: true });
  }

  isConfigured(): boolean {
    return this.transporters !== null;
  }

  /** Connects and signs in; sends nothing. */
  async verify(mailbox: Mailbox): Promise<void> {
    if (!this.transporters) throw new Error('Email is not configured (SMTP_HOST).');
    await this.transporters[mailbox].verify();
  }

  async send({ to, subject, html, text = subject, mailbox = 'general' }: IMail): Promise<string> {
    if (!this.transporters) throw new Error('Email is not configured (SMTP_HOST).');
    const { replyTo } = this;
    try {
      const sent = (await this.transporters[mailbox].sendMail({
        from: this.senders[mailbox],
        replyTo,
        to: this.onlyTo ?? to,
        subject,
        text,
        html,
      })) as { readonly messageId: string };
      return sent.messageId;
    } catch (error) {
      const code = error instanceof Error && 'code' in error ? String(error.code) : 'unknown';
      // eslint-disable-next-line preserve-caught-error -- it names the recipient, which must not reach the logs
      throw new Error(`The mail server did not take the message (${code}).`);
    }
  }
}
