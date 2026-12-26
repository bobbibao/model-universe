import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import { createRecoveryCodes } from '../../../../domain/second-factor/second-factor.entity.js';
import { AUTHENTICATOR, type IAuthenticator } from '../../ports/authenticator.interface.js';
import {
  type ISecondFactorRepository,
  SECOND_FACTOR_REPOSITORY,
} from '../../ports/second-factor.repository.interface.js';
import { PasswordGate } from '../../../passwords/services/password.gate.js';
import { SessionOpener } from '../../../sessions/services/session.opener.js';
import { ConfirmSecondFactorSetupCommand, type IConfirmedSecondFactor } from './confirm-second-factor-setup.command.js';

@CommandHandler(ConfirmSecondFactorSetupCommand)
export class ConfirmSecondFactorSetupHandler implements ICommandHandler<ConfirmSecondFactorSetupCommand> {
  constructor(
    private readonly gate: PasswordGate,
    @Inject(SECOND_FACTOR_REPOSITORY) private readonly factors: ISecondFactorRepository,
    @Inject(AUTHENTICATOR) private readonly authenticator: IAuthenticator,
    private readonly sessions: SessionOpener,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  execute(command: ConfirmSecondFactorSetupCommand): Promise<IConfirmedSecondFactor> {
    return this.gate.pass(command, async ({ account, sessionVersion }) => {
      account.assertBackOffice();
      const recoveryCodes = createRecoveryCodes();
      await this.unitOfWork.run(async (transaction) => {
        const factor = await this.factors.lock(account.props.id, transaction);
        const { pendingSecret } = factor.props;
        if (pendingSecret === null) {
          throw new ConflictError('Start the setup of the app first.', { reason: 'SECOND_FACTOR_SETUP_NOT_STARTED' });
        }
        const timeStep = await this.authenticator.verify(pendingSecret, command.code, 0);
        if (timeStep === null) {
          throw new InvalidRequestError('The code is wrong.', { reason: 'WRONG_SECOND_FACTOR' });
        }
        factor.confirmSetup(timeStep, recoveryCodes);
        await this.factors.save(factor, transaction);
      });
      return { ...(await this.sessions.open(account, sessionVersion, 'admin')), recoveryCodes };
    });
  }
}
