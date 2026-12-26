import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { hashSessionToken } from '../../../../domain/sessions/session.policy.js';
import { type ISessionRepository, SESSION_REPOSITORY } from '../../ports/session.repository.interface.js';
import { SignOutCommand } from './sign-out.command.js';

@CommandHandler(SignOutCommand)
export class SignOutHandler implements ICommandHandler<SignOutCommand> {
  constructor(@Inject(SESSION_REPOSITORY) private readonly sessions: ISessionRepository) {}

  execute({ sessionToken }: SignOutCommand): Promise<void> {
    return this.sessions.remove(hashSessionToken(sessionToken));
  }
}
