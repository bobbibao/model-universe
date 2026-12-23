import { type RateLimiterAbstract, RateLimiterRes } from 'rate-limiter-flexible';

/** The seconds to wait when the limit is reached; the limiter rejects with its state then. */
export const consumeRateLimit = async (limiter: RateLimiterAbstract, key: string): Promise<number | null> => {
  try {
    await limiter.consume(key);
    return null;
  } catch (refusal) {
    if (refusal instanceof RateLimiterRes) return Math.ceil(refusal.msBeforeNext / 1000);
    throw refusal;
  }
};
