import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  type ISecondFactorRepository,
  SECOND_FACTOR_REPOSITORY,
} from '../../../second-factor/ports/second-factor.repository.interface.js';
import { PasswordGate } from '../../../passwords/services/password.gate.js';
import { SecondFactorNeededError } from '../../../second-factor/services/second-factor-needed.error.js';
import { SecondFactorVerifier } from '../../../second-factor/services/second-factor.verifier.js';
import { type IOpenedSession, SessionOpener } from '../../services/session.opener.js';
import { SignInAdminCommand } from './sign-in-admin.command.js';

@CommandHandler(SignInAdminCommand)
export class SignInAdminHandler implements ICommandHandler<SignInAdminCommand> {
  constructor(
    private readonly gate: PasswordGate,
    @Inject(SECOND_FACTOR_REPOSITORY) private readonly factors: ISecondFactorRepository,
    private readonly verifier: SecondFactorVerifier,
    private readonly sessions: SessionOpener,
  ) {}

  execute(command: SignInAdminCommand): Promise<IOpenedSession> {
    return this.gate.pass(command, async ({ account, sessionVersion }) => {
      account.assertBackOffice();
      if (!(await this.factors.hasEnabled(account.props.id))) {
        throw new SecondFactorNeededError('Set up an authenticator app first.', {
          reason: 'SECOND_FACTOR_SETUP_REQUIRED',
        });
      }
      if (!command.code) {
        throw new SecondFactorNeededError('Enter the code of the authenticator app.', {
          reason: 'SECOND_FACTOR_REQUIRED',
        });
      }
      await this.verifier.verify(account.props.id, command.code);
      return this.sessions.open(account, sessionVersion, 'admin');
    });
  }
}
