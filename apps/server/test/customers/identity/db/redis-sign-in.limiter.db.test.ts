import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import { afterEach, expect, inject, it } from 'vitest';
import { RedisSignInLimiter } from '#modules/customers/identity/infrastructure/redis/redis-sign-in.limiter.js';
import type { Env } from '#platform/config/env.schema.js';
import { RateLimiterFactory } from '#platform/http/rate-limiter.factory.js';

const attempt = { email: 'khach@example.com', sourceIp: '192.0.2.1' };

let factories: RateLimiterFactory[] = [];
const createLimiter = async (redisUrl: string) => {
  const factory = new RateLimiterFactory(new ConfigService<Env, true>({ REDIS_URL: redisUrl }));
  factories.push(factory);
  await factory.onModuleInit();
  return new RedisSignInLimiter(factory);
};
afterEach(() => {
  for (const factory of factories) factory.onModuleDestroy();
  factories = [];
});

it('counts for every process together and keeps no email address in Redis', async () => {
  const redisUrl = new URL('/999', inject('redisUrl')).href;
  const [first, second] = await Promise.all([createLimiter(redisUrl), createLimiter(redisUrl)]);
  for (let failure = 0; failure < 5; failure++) {
    expect(await (failure % 2 === 0 ? first : second).take(attempt)).toBeNull();
  }
  expect(await first.take(attempt)).toBeGreaterThan(0);
  expect(await second.take(attempt)).toBeGreaterThan(0);

  const redis = new Redis(redisUrl);
  const keys = await redis.keys('*');
  await redis.quit();
  expect(keys).toHaveLength(2);
  expect(keys.join()).not.toContain(attempt.email);
});

it('still limits and still lets people in while Redis does not answer, without a wait', { timeout: 1000 }, async () => {
  const limiter = await createLimiter('redis://127.0.0.1:1');
  await limiter.take(attempt);
  await limiter.clear(attempt);
  for (let failure = 0; failure < 5; failure++) expect(await limiter.take(attempt)).toBeNull();
  expect(await limiter.take(attempt)).toBeGreaterThan(0);
});
