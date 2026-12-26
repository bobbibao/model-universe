import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { UnauthorizedError } from '#common/domain/errors.js';
import { hashSessionToken } from '../../../../domain/sessions/session.policy.js';
import { type ISessionRepository, SESSION_REPOSITORY } from '../../../sessions/ports/session.repository.interface.js';
import { PasswordGate } from '../../../passwords/services/password.gate.js';
import { StepUpCommand } from './step-up.command.js';

@CommandHandler(StepUpCommand)
export class StepUpHandler implements ICommandHandler<StepUpCommand> {
  constructor(
    private readonly gate: PasswordGate,
    @Inject(SESSION_REPOSITORY) private readonly sessions: ISessionRepository,
  ) {}

  /** The same limits as signing in: a stolen session must not be a way to guess the password. */
  async execute({ sessionToken, password, sourceIp }: StepUpCommand): Promise<Date> {
    const tokenHash = hashSessionToken(sessionToken);
    const session = await this.sessions.find(tokenHash, 'admin');
    if (!session) throw new UnauthorizedError('Sign in to continue.');
    const { email } = session.account.props;
    return this.gate.pass({ email, password, sourceIp }, async () => {
      const steppedUpAt = new Date();
      await this.sessions.stepUp(tokenHash, steppedUpAt);
      return steppedUpAt;
    });
  }
}
