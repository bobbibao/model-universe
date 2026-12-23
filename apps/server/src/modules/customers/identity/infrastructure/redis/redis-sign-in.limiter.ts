import { createHash } from 'node:crypto';
import { Injectable, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import { RateLimiterMemory, RateLimiterRedis, RateLimiterRes } from 'rate-limiter-flexible';
import type { Env } from '#platform/config/env.schema.js';
import type { ISignInAttempt, ISignInLimiter } from '../../application/ports/sign-in-limiter.interface.js';

const WINDOW_SECONDS = 15 * 60;
const MAX_FAILURES_PER_ACCOUNT = 5;
const MAX_FAILURES_PER_ADDRESS = 20;

const accountKey = ({ email, sourceIp }: ISignInAttempt) =>
  createHash('sha256').update(`${sourceIp} ${email}`).digest('hex');

/** Shared by every api process; while Redis does not answer, each process counts for itself. */
@Injectable()
export class RedisSignInLimiter implements ISignInLimiter, OnModuleInit, OnModuleDestroy {
  private readonly redis: Redis;
  private readonly perAccount: RateLimiterRedis;
  private readonly perAddress: RateLimiterRedis;

  constructor(config: ConfigService<Env, true>) {
    this.redis = new Redis(config.get('REDIS_URL', { infer: true }), {
      lazyConnect: true,
      // Nobody waits for a lost connection: the process counts for itself until it is back.
      enableOfflineQueue: false,
      maxRetriesPerRequest: 0,
      commandTimeout: 1000,
    });
    // Without a listener ioredis prints every lost connection; the readiness check reports it.
    this.redis.on('error', () => undefined);
    this.perAccount = this.createLimiter('sign-in-account', MAX_FAILURES_PER_ACCOUNT);
    this.perAddress = this.createLimiter('sign-in-address', MAX_FAILURES_PER_ADDRESS);
  }

  async take(attempt: ISignInAttempt): Promise<number | null> {
    const accountWait = await this.consume(this.perAccount, accountKey(attempt));
    if (accountWait !== null) return accountWait;
    const addressWait = await this.consume(this.perAddress, attempt.sourceIp);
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

  /** Keeps trying in the background when Redis does not answer yet. */
  async onModuleInit(): Promise<void> {
    await this.redis.connect().catch(() => undefined);
  }

  onModuleDestroy(): void {
    this.redis.disconnect();
  }

  private createLimiter(keyPrefix: string, points: number): RateLimiterRedis {
    const limit = { keyPrefix, points, duration: WINDOW_SECONDS };
    return new RateLimiterRedis({
      ...limit,
      storeClient: this.redis,
      rejectIfRedisNotReady: true,
      insuranceLimiter: new RateLimiterMemory(limit),
    });
  }

  /** The seconds to wait when the limit is reached; the limiter rejects with its state then. */
  private async consume(limiter: RateLimiterRedis, key: string): Promise<number | null> {
    try {
      await limiter.consume(key);
      return null;
    } catch (refusal) {
      if (refusal instanceof RateLimiterRes) return Math.ceil(refusal.msBeforeNext / 1000);
      throw refusal;
    }
  }
}
