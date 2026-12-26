export type MailLocale = 'vi' | 'en';

/** Emails the person is waiting for: each call answers after the mail server took the message and throws otherwise. */
export interface IAccountMailer {
  sendSignUpCode(email: string, code: string, validMinutes: number): Promise<void>;
  sendPasswordResetLink(email: string, token: string, validMinutes: number, locale: MailLocale): Promise<void>;
}

export const ACCOUNT_MAILER = Symbol('ACCOUNT_MAILER');
