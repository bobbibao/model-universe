import { Command } from '@nestjs/cqrs';
import type { Account } from '../../../../domain/account.entity.js';

export interface IRegistration {
  readonly registrationToken: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly gender: 'M' | 'F';
  readonly phone: string;
  readonly address: string;
  readonly password: string;
  readonly birthDate?: string | undefined;
  /** Of the member who brought this person; whoever gives the points checks it. */
  readonly referralCode?: string | undefined;
}

/** Step 3 of signing up: creates the account of the proven email address. */
export class RegisterAccountCommand extends Command<Account> {
  constructor(readonly registration: IRegistration) {
    super();
  }
}
