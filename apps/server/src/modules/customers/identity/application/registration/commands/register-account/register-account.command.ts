import { Command } from '@nestjs/cqrs';
import type { Account } from '../../../../domain/accounts/account.entity.js';

export interface IRegistration {
  readonly registrationToken: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly gender: 'M' | 'F';
  readonly phone: string;
  readonly address: string;
  readonly password: string;
}

/** Step 3 of signing up: creates the account of the proven email address. */
export class RegisterAccountCommand extends Command<Account> {
  constructor(readonly registration: IRegistration) {
    super();
  }
}
