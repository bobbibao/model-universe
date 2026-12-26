import { Inject, Injectable } from '@nestjs/common';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError } from '#common/domain/errors.js';
import { RateLimitedError } from '#common/domain/rate-limited.error.js';
import type { SecondFactor } from '../../../domain/second-factor/second-factor.entity.js';
import { AUTHENTICATOR, type IAuthenticator } from '../ports/authenticator.interface.js';
import { type ISecondFactorLimiter, SECOND_FACTOR_LIMITER } from '../ports/second-factor-limiter.interface.js';
import { type ISecondFactorRepository, SECOND_FACTOR_REPOSITORY } from '../ports/second-factor.repository.interface.js';

const APP_CODE = /^\d{6}$/;

@Injectable()
export class SecondFactorVerifier {
  constructor(
    @Inject(SECOND_FACTOR_REPOSITORY) private readonly factors: ISecondFactorRepository,
    @Inject(SECOND_FACTOR_LIMITER) private readonly limiter: ISecondFactorLimiter,
    @Inject(AUTHENTICATOR) private readonly authenticator: IAuthenticator,
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
  ) {}

  /** Uses up a code of the app or a recovery code; each works once, also when two requests arrive at once. */
  async verify(userId: number, code: string): Promise<void> {
    const waitSeconds = await this.limiter.take(userId);
    if (waitSeconds !== null) {
      throw new RateLimitedError('Too many wrong codes. Try again later.', waitSeconds, 'TOO_MANY_SECOND_FACTOR_CODES');
    }
    const isRight = await this.unitOfWork.run(async (transaction) => {
      const factor = await this.factors.lock(userId, transaction);
      if (!(await this.use(factor, code))) return false;
      await this.factors.save(factor, transaction);
      return true;
    });
    if (!isRight) throw new InvalidRequestError('The code is wrong or was used.', { reason: 'WRONG_SECOND_FACTOR' });
    await this.limiter.clear(userId);
  }

  private async use(factor: SecondFactor, code: string): Promise<boolean> {
    if (!APP_CODE.test(code)) return factor.useRecoveryCode(code);
    const { secret, lastTimeStep } = factor.props;
    const timeStep = secret === null ? null : await this.authenticator.verify(secret, code, lastTimeStep);
    if (timeStep === null) return false;
    factor.useCode(timeStep);
    return true;
  }
}
