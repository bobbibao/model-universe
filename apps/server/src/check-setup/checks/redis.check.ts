import { Redis } from 'ioredis';
import { checkOf, ok, wrong } from '../check.js';

const TIMEOUT_MS = 10_000;

export const redisCheck = checkOf({
  title: 'Redis',
  advice: 'chạy dịch vụ redis (up --detach --wait redis) và kiểm tra REDIS_PASSWORD.',
  needs: ['REDIS_URL'],
  whenEmpty: () => wrong('Chưa có địa chỉ Redis.', 'điền REDIS_PASSWORD.'),
  run: async ({ REDIS_URL: url }) => {
    let failure: Error | undefined;
    const redis = new Redis(url, { lazyConnect: true, retryStrategy: () => null, connectTimeout: TIMEOUT_MS });
    // The reason is in this event; the call itself only says that the connection is closed.
    redis.on('error', (error: Error) => (failure = error));
    try {
      await redis.connect();
      await redis.ping();
      return ok('Kết nối được.');
    } catch (error) {
      throw failure ?? error;
    } finally {
      redis.disconnect();
    }
  },
});
