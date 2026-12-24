import { Injectable } from '@nestjs/common';
import type { RateLimiterRedis } from 'rate-limiter-flexible';
import { RateLimitedError } from '#common/domain/rate-limited.error.js';
import { consumeRateLimit } from '#platform/http/consume-rate-limit.js';
import { RateLimiterFactory } from '#platform/http/rate-limiter.factory.js';

const QUESTION_LIMIT = { keyPrefix: 'assistant', points: 60, duration: 10 * 60 };
/** Of all visitors, in one process. */
const MAX_AT_ONCE = 16;
const QUEUE_MS = 15_000;

const busy = (seconds: number) =>
  new RateLimitedError('The assistant is busy. Try again in a moment.', seconds, 'ASSISTANT_BUSY');

/**
 * Every question costs money. An address, not an account, asks one at a time and 60 in ten minutes, so nobody gets more
 * by changing accounts; what is too much at once waits a little.
 */
@Injectable()
export class AssistantTurns {
  private readonly limiter: RateLimiterRedis;
  private readonly talking = new Set<string>();
  private readonly queue: (() => void)[] = [];
  private running = 0;

  constructor(limiters: RateLimiterFactory) {
    this.limiter = limiters.create(QUESTION_LIMIT);
  }

  async take(address: string, turn: () => Promise<void>): Promise<void> {
    if (this.talking.has(address)) throw busy(5);
    this.talking.add(address);
    try {
      const waitSeconds = await consumeRateLimit(this.limiter, address);
      if (waitSeconds !== null) throw busy(waitSeconds);
      if (!(await this.enter())) throw busy(10);
      try {
        await turn();
      } finally {
        this.leave();
      }
    } finally {
      this.talking.delete(address);
    }
  }

  private enter(): Promise<boolean> {
    if (this.running < MAX_AT_ONCE) {
      this.running++;
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      const enter = () => {
        clearTimeout(timer);
        resolve(true);
      };
      const timer = setTimeout(() => {
        this.queue.splice(this.queue.indexOf(enter), 1);
        resolve(false);
      }, QUEUE_MS);
      this.queue.push(enter);
    });
  }

  /** The place goes to who waits longest. */
  private leave(): void {
    const next = this.queue.shift();
    if (next) next();
    else this.running--;
  }
}
