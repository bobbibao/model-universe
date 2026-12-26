import { Command } from '@nestjs/cqrs';
import type { IOpenedSession } from '../../../sessions/services/session.opener.js';

export interface IConfirmedSecondFactor extends IOpenedSession {
  /** Shown once; each opens the account once when the phone is lost. */
  readonly recoveryCodes: readonly string[];
}

/** The first code of the new app turns it on and signs the person in. */
export class ConfirmSecondFactorSetupCommand extends Command<IConfirmedSecondFactor> {
  constructor(
    readonly email: string,
    readonly password: string,
    readonly code: string,
    readonly sourceIp: string,
  ) {
    super();
  }
}
