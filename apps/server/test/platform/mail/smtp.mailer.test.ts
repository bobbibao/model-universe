import { ConfigService } from '@nestjs/config';
import { beforeEach, expect, it, vi } from 'vitest';
import type { Env } from '#platform/config/env.schema.js';
import { SmtpMailer } from '#platform/mail/smtp.mailer.js';

const sendMail = vi.hoisted(() => vi.fn());
vi.mock('nodemailer', () => ({ createTransport: () => ({ sendMail }) }));

const sentTo = async (env: Partial<Env>) => {
  const mailer = new SmtpMailer(new ConfigService<Env, true>({ SMTP_HOST: 'mail.example', SMTP_PORT: 587, ...env }));
  await mailer.send({ to: 'khach@example.com', subject: 'Đơn hàng', html: '<p>Đơn hàng</p>' });
  return (sendMail.mock.calls[0] as [{ to: string }])[0].to;
};

beforeEach(() => sendMail.mockReset().mockResolvedValue({ messageId: '1' }));

it('writes to the customer', async () => {
  expect(await sentTo({})).toBe('khach@example.com');
});

it('writes to nobody but the one address of a rehearsal', async () => {
  expect(await sentTo({ MAIL_ONLY_TO: 'chu-shop@example.com' })).toBe('chu-shop@example.com');
});
