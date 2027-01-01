import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openLiveStream } from '../src/index.js';

class FakeEventSource {
  static readonly CLOSED = 2;
  static readonly opened: FakeEventSource[] = [];
  readyState = 1;
  onmessage: ((event: { readonly data: string }) => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(readonly url: string) {
    FakeEventSource.opened.push(this);
  }

  close(): void {
    this.readyState = FakeEventSource.CLOSED;
  }

  fail(readyState: number): void {
    this.readyState = readyState;
    this.onerror?.();
  }
}
const urls = (): string[] => FakeEventSource.opened.map(({ url }) => url);
const latest = (): FakeEventSource => {
  const source = FakeEventSource.opened.at(-1);
  if (!source) throw new Error('No stream was opened.');
  return source;
};

beforeEach(() => {
  vi.useFakeTimers();
  FakeEventSource.opened.length = 0;
  vi.stubGlobal('EventSource', FakeEventSource);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a live stream', () => {
  it('goes on after the last news once the server refused it, and waits longer each time', () => {
    const news: unknown[] = [];
    openLiveStream({ url: '/stream', onNews: (item) => news.push(item) });
    latest().onmessage?.({ data: '{"latestId":4}' });
    expect(news).toEqual([{ latestId: 4 }]);
    latest().fail(2);
    vi.advanceTimersByTime(5000);
    expect(urls()).toEqual(['/stream', '/stream?after=4']);
    latest().fail(2);
    vi.advanceTimersByTime(9999);
    expect(urls()).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(urls()).toHaveLength(3);
  });

  it('leaves a lost connection to the browser', () => {
    openLiveStream({ url: '/stream', onNews: () => undefined });
    latest().fail(0);
    vi.advanceTimersByTime(600_000);
    expect(urls()).toHaveLength(1);
  });

  it('ends for good', () => {
    const close = openLiveStream({ url: '/stream', onNews: () => undefined });
    latest().fail(2);
    close();
    vi.advanceTimersByTime(600_000);
    expect(urls()).toHaveLength(1);
    expect(latest().readyState).toBe(FakeEventSource.CLOSED);
  });
});
