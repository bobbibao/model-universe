import { type IRateLimiterOptions, RateLimiterMemory } from 'rate-limiter-flexible';
import { beforeEach, expect, it, vi } from 'vitest';
import { AssistantTurns } from '#modules/operations/agent-gateway/presentation/customer/assistant.turns.js';
import type { RateLimiterFactory } from '#platform/http/rate-limiter.factory.js';

const limiters = { create: (limit: IRateLimiterOptions) => new RateLimiterMemory(limit) };
const done = () => Promise.resolve();

let turns: AssistantTurns;
beforeEach(() => {
  turns = new AssistantTurns(limiters as unknown as RateLimiterFactory);
});

/** Takes turns that go on until they are ended. */
const talk = (address: string) => {
  let end: () => void = () => undefined;
  const ended = new Promise<void>((resolve) => {
    end = resolve;
  });
  const started = vi.fn(() => ended);
  return { turn: turns.take(address, started), started, end };
};

it('a visitor asks one question at a time, also after one that failed', async () => {
  const first = talk('a');
  await expect(turns.take('a', done)).rejects.toMatchObject({ retryAfterSeconds: 5 });
  await turns.take('b', done);
  first.end();
  await first.turn;
  await expect(turns.take('a', () => Promise.reject(new Error('x')))).rejects.toThrow('x');
  await turns.take('a', done);
});

it('a visitor asks 60 questions in ten minutes', async () => {
  for (let count = 0; count < 60; count++) await turns.take('a', done);
  await expect(turns.take('a', done)).rejects.toMatchObject({ retryAfterSeconds: 600, code: 'rate_limited' });
  await turns.take('b', done);
});

it('sixteen are answered at once; the next one waits, but not for ever', async () => {
  vi.useFakeTimers();
  try {
    const running = Array.from({ length: 16 }, (_, index) => talk(`v${index}`));
    const [next, last] = [talk('next'), talk('last')];
    const refusal = expect(last.turn).rejects.toMatchObject({ retryAfterSeconds: 10 });
    await vi.advanceTimersByTimeAsync(1000);
    expect(next.started).not.toHaveBeenCalled();
    running[0]!.end();
    await vi.advanceTimersByTimeAsync(0);
    expect(next.started).toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(15_000);
    await refusal;
    expect(last.started).not.toHaveBeenCalled();
    for (const { end } of [...running, next]) end();
    await Promise.all([...running, next].map(({ turn }) => turn));
    await turns.take('last', done);
  } finally {
    vi.useRealTimers();
  }
});
