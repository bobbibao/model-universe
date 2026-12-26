import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { AUTHENTICATOR, type IAuthenticator } from '../../ports/authenticator.interface.js';
import {
  type ISecondFactorRepository,
  SECOND_FACTOR_REPOSITORY,
} from '../../ports/second-factor.repository.interface.js';
import { PasswordGate } from '../../../passwords/services/password.gate.js';
import { SecondFactorNeededError } from '../../services/second-factor-needed.error.js';
import { SecondFactorVerifier } from '../../services/second-factor.verifier.js';
import { BeginSecondFactorSetupCommand, type ISecondFactorSetup } from './begin-second-factor-setup.command.js';

@CommandHandler(BeginSecondFactorSetupCommand)
export class BeginSecondFactorSetupHandler implements ICommandHandler<BeginSecondFactorSetupCommand> {
  constructor(
    private readonly gate: PasswordGate,
    @Inject(SECOND_FACTOR_REPOSITORY) private readonly factors: ISecondFactorRepository,
    private readonly verifier: SecondFactorVerifier,
    @Inject(AUTHENTICATOR) private readonly authenticator: IAuthenticator,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  /** A second call gives a new secret; nothing counts until the app showed a right code. */
  execute(command: BeginSecondFactorSetupCommand): Promise<ISecondFactorSetup> {
    return this.gate.pass(command, async ({ account }) => {
      account.assertBackOffice();
      const { id, email } = account.props;
      const isProven = await this.proveCurrentApp(id, command.code);
      const secret = this.authenticator.createSecret();
      await this.unitOfWork.run(async (transaction) => {
        const factor = await this.factors.lock(id, transaction);
        // Another request finished a setup in the meantime.
        if (factor.isEnabled && !isProven) throw this.codeNeeded();
        factor.beginSetup(secret);
        await this.factors.save(factor, transaction);
      });
      return { secret, uri: this.authenticator.setupUri(email, secret) };
    });
  }

  private async proveCurrentApp(userId: number, code: string | undefined): Promise<boolean> {
    if (!(await this.factors.hasEnabled(userId))) return false;
    if (!code) throw this.codeNeeded();
    await this.verifier.verify(userId, code);
    return true;
  }

  private codeNeeded(): SecondFactorNeededError {
    return new SecondFactorNeededError('Enter a code of the current app or a recovery code.', {
      reason: 'SECOND_FACTOR_REQUIRED',
    });
  }
}
