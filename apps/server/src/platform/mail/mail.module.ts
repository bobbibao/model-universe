import { Module } from '@nestjs/common';
import { MAILER } from '#common/application/mailer.interface.js';
import { SmtpMailer } from './smtp.mailer.js';

@Module({ providers: [{ provide: MAILER, useClass: SmtpMailer }], exports: [MAILER] })
export class MailModule {}
