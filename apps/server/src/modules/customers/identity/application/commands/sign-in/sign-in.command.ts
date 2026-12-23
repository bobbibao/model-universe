import { Command } from '@nestjs/cqrs';
import type { IAccount } from '../../../domain/account.js';

export interface ISignedIn {
  readonly account: IAccount;
  readonly sessionToken: string;
  readonly expiresAt: Date;
}

/** Someone enters email and password in the shop. */
export class SignInCommand extends Command<ISignedIn> {
  constructor(
    readonly email: string,
    readonly password: string,
    readonly sourceIp: string,
  ) {
    super();
  }
}
