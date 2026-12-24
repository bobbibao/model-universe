/** Orders can have a mailbox of their own, so that customers recognise and answer it. */
export type Mailbox = 'general' | 'orders';

export interface IMail {
  readonly to: string;
  readonly subject: string;
  readonly html: string;
  /** For mail programs that show no HTML; the subject when it is missing. */
  readonly text?: string;
  readonly mailbox?: Mailbox;
}

export interface IMailer {
  /** Without a mail server nothing can be sent. */
  isConfigured(): boolean;
  /** The id the mail server gave the message. Throws when it was not taken; the error never names the recipient. */
  send(mail: IMail): Promise<string>;
}

export const MAILER = Symbol('MAILER');
