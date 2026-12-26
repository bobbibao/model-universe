import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { RateLimiterRedis } from 'rate-limiter-flexible';
import { consumeRateLimit } from '#platform/http/consume-rate-limit.js';
import { RateLimiterFactory } from '#platform/http/rate-limiter.factory.js';
import type { ISignInAttempt, ISignInLimiter } from '../../application/sessions/ports/sign-in-limiter.interface.js';

const WINDOW_SECONDS = 15 * 60;
const MAX_FAILURES_PER_ACCOUNT = 5;
const MAX_FAILURES_PER_ADDRESS = 20;

const accountKey = ({ email, sourceIp }: ISignInAttempt) =>
  createHash('sha256').update(`${sourceIp} ${email}`).digest('hex');

@Injectable()
export class RedisSignInLimiter implements ISignInLimiter {
  private readonly perAccount: RateLimiterRedis;
  private readonly perAddress: RateLimiterRedis;

  constructor(factory: RateLimiterFactory) {
    const window = { duration: WINDOW_SECONDS };
    this.perAccount = factory.create({ ...window, keyPrefix: 'sign-in-account', points: MAX_FAILURES_PER_ACCOUNT });
    this.perAddress = factory.create({ ...window, keyPrefix: 'sign-in-address', points: MAX_FAILURES_PER_ADDRESS });
  }

  async take(attempt: ISignInAttempt): Promise<number | null> {
    const accountWait = await consumeRateLimit(this.perAccount, accountKey(attempt));
    if (accountWait !== null) return accountWait;
    const addressWait = await consumeRateLimit(this.perAddress, attempt.sourceIp);
    if (addressWait !== null) await this.perAccount.reward(accountKey(attempt));
    return addressWait;
  }

  async giveBack(attempt: ISignInAttempt): Promise<void> {
    await this.perAccount.reward(accountKey(attempt));
    await this.perAddress.reward(attempt.sourceIp);
  }

  async clear(attempt: ISignInAttempt): Promise<void> {
    await this.perAccount.delete(accountKey(attempt));
    await this.perAddress.reward(attempt.sourceIp);
  }
}
