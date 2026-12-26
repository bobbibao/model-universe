import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { PasswordGate } from '../../../passwords/services/password.gate.js';
import { type IOpenedSession, SessionOpener } from '../../services/session.opener.js';
import { SignInCommand } from './sign-in.command.js';

@CommandHandler(SignInCommand)
export class SignInHandler implements ICommandHandler<SignInCommand> {
  constructor(
    private readonly gate: PasswordGate,
    private readonly sessions: SessionOpener,
  ) {}

  execute(command: SignInCommand): Promise<IOpenedSession> {
    return this.gate.pass(command, ({ account, sessionVersion }) =>
      this.sessions.open(account, sessionVersion, 'shop'),
    );
  }
}
