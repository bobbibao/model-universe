import type { IMail, IMailer } from '#common/application/mailer.interface.js';

/** Keeps the emails instead of sending them. */
export class FakeMailer implements IMailer {
  readonly sent: IMail[] = [];
  hasServer = true;
  isFailing = false;

  isConfigured(): boolean {
    return this.hasServer;
  }

  send(mail: IMail): Promise<string> {
    if (this.isFailing) return Promise.reject(new Error('The mail server did not take the message (ECONNREFUSED).'));
    this.sent.push(mail);
    return Promise.resolve(`mail-${this.sent.length}`);
  }
}
