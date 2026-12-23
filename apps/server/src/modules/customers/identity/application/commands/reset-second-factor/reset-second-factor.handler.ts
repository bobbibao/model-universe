import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ACCOUNT_REPOSITORY, type IAccountRepository } from '../../ports/account.repository.interface.js';
import {
  type ISecondFactorRepository,
  SECOND_FACTOR_REPOSITORY,
} from '../../ports/second-factor.repository.interface.js';
import { ResetSecondFactorCommand } from './reset-second-factor.command.js';

@CommandHandler(ResetSecondFactorCommand)
export class ResetSecondFactorHandler implements ICommandHandler<ResetSecondFactorCommand> {
  constructor(
    @Inject(ACCOUNT_REPOSITORY) private readonly accounts: IAccountRepository,
    @Inject(SECOND_FACTOR_REPOSITORY) private readonly factors: ISecondFactorRepository,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  /** Also ends every session, because the lost phone may be signed in. A second call changes nothing. */
  execute({ userId }: ResetSecondFactorCommand): Promise<void> {
    return this.unitOfWork.run(async (transaction) => {
      if (await this.factors.remove(userId, transaction)) await this.accounts.endSessions(userId, transaction);
    });
  }
}
