import type { MessageEvent } from '@nestjs/common';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { INotificationOptions } from '#modules/operations/notifications/application/announcements/notification-options.interface.js';
import { LiveNoticesService } from '#modules/operations/notifications/application/notices/live-notices.service.js';

vi.mock('ioredis', () => ({
  Redis: class {
    on() {
      return this;
    }
    disconnect() {
      return undefined;
    }
  },
}));

const service = new LiveNoticesService({ redisUrl: 'redis://nowhere' } as INotificationOptions);
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const listen = (options: Partial<Parameters<typeof service.stream<{ readonly latestId: number }>>[0]>) => {
  const events: MessageEvent[] = [];
  const subscription = service
    .stream({ inbox: 'staff', userId: 1, read: () => Promise.resolve({ latestId: 970 }), ...options })
    .subscribe((event) => events.push(event));
  return { events, subscription };
};

it('repeats the last position in every heartbeat, so that a browser never comes back with another one', async () => {
  const { events, subscription } = listen({ positionOf: ({ latestId }) => latestId });
  await vi.advanceTimersByTimeAsync(60_000);
  subscription.unsubscribe();
  expect(events.map(({ type, id }) => [type, id])).toEqual([
    [undefined, '970'],
    ['ping', '970'],
    ['ping', '970'],
  ]);
});

it('leaves the position empty where there is none, instead of letting the framework count', async () => {
  const { events, subscription } = listen({});
  await vi.advanceTimersByTimeAsync(30_000);
  subscription.unsubscribe();
  expect(events.map(({ id }) => id)).toEqual(['', '']);
});

it('finds by itself what no signal told, and says nothing twice', async () => {
  let latestId = 1;
  const { events, subscription } = listen({ read: () => Promise.resolve({ latestId }), recheckMs: 60_000 });
  await vi.advanceTimersByTimeAsync(130_000);
  latestId = 2;
  await vi.advanceTimersByTimeAsync(60_000);
  subscription.unsubscribe();
  expect(events.filter(({ type }) => type === undefined).map(({ data }) => data)).toEqual([
    { latestId: 1 },
    { latestId: 2 },
  ]);
});
