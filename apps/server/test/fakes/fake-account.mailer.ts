import type { IAccountMailer } from '#modules/customers/identity/application/accounts/ports/account-mailer.interface.js';

interface ISentEmail {
  readonly email: string;
  /** The code or the token of the link. */
  readonly secret: string;
  readonly locale?: string;
}

export class FakeAccountMailer implements IAccountMailer {
  readonly sent: ISentEmail[] = [];
  isDown = false;

  async sendSignUpCode(email: string, code: string): Promise<void> {
    await this.send({ email, secret: code });
  }

  async sendPasswordResetLink(email: string, token: string, _validMinutes: number, locale: string): Promise<void> {
    await this.send({ email, secret: token, locale });
  }

  lastSecret(email: string): string {
    const last = this.sent.findLast((message) => message.email === email);
    if (!last) throw new Error(`No email went to ${email}.`);
    return last.secret;
  }

  private send(message: ISentEmail): Promise<void> {
    if (this.isDown) return Promise.reject(new Error('The mail server does not answer.'));
    this.sent.push(message);
    return Promise.resolve();
  }
}
