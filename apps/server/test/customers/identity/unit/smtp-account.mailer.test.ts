import { existsSync } from 'node:fs';
import { ConfigService } from '@nestjs/config';
import { expect, it } from 'vitest';
import { AccountMailer } from '#modules/customers/identity/infrastructure/smtp/account.mailer.js';
import { renderEmail } from '#common/application/email-layout.js';
import { SmtpMailer } from '#platform/mail/smtp.mailer.js';
import type { Env } from '#platform/config/env.schema.js';

const mailerWith = (env: Partial<Env>) => {
  const config = new ConfigService<Env, true>({ SHOP_PUBLIC_URL: 'https://shop.example', ...env });
  return new AccountMailer(new SmtpMailer(config), config);
};

it('says that email is not configured instead of losing the message silently', async () => {
  const mailer = mailerWith({});
  await expect(mailer.sendSignUpCode('khach@example.com', '123456', 10)).rejects.toThrow('not configured');
});

it('names no recipient when the mail server cannot be reached', async () => {
  const mailer = mailerWith({ SMTP_HOST: '127.0.0.1', SMTP_PORT: 1 });
  await expect(mailer.sendPasswordResetLink('khach@example.com', 'token', 15, 'vi')).rejects.toThrow(
    /^The mail server did not take the message \(E\w+\)\.$/,
  );
});

it('links to the shop and shows a button only when there is one', () => {
  const content = {
    preheader: '',
    badge: 'Thử',
    title: 'Tiêu đề',
    contentHtml: '<p>Nội dung</p>',
    noteHtml: 'Ghi chú',
  };
  expect(renderEmail(content, 'https://shop.example')).toContain('https://shop.example/brand/email-logo.png');
  // The shop serves it: a mail has no pictures of its own.
  expect(existsSync(new URL('../../../../../storefront/public/brand/email-logo.png', import.meta.url))).toBe(true);
  expect(renderEmail(content, 'https://shop.example')).not.toMatch(/undefined|localhost/);
  const actionButton = { text: 'Mở', url: 'https://shop.example/vi#token=abc' };
  expect(renderEmail({ ...content, actionButton }, 'https://shop.example')).toContain(`href="${actionButton.url}"`);
});
