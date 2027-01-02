import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openLiveStream } from '../src/index.js';

class FakeEventSource {
  static readonly CLOSED = 2;
  static readonly opened: FakeEventSource[] = [];
  readyState = 1;
  onmessage: ((event: { readonly data: string }) => void) | null = null;
  onerror: (() => void) | null = null;

  private beat: (() => void) | undefined;

  constructor(readonly url: string) {
    FakeEventSource.opened.push(this);
  }

  addEventListener(_type: 'ping', listener: () => void): void {
    this.beat = listener;
  }

  ping(): void {
    this.beat?.();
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

let page: EventTarget & { visibilityState?: string };
let browser: EventTarget;
beforeEach(() => {
  vi.useFakeTimers();
  page = new EventTarget();
  page.visibilityState = 'visible';
  browser = new EventTarget();
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', browser);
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

  it('never goes back behind the last news, whatever number the server says', () => {
    openLiveStream({ url: '/stream', onNews: () => undefined });
    latest().onmessage?.({ data: '{"latestId":970}' });
    latest().onmessage?.({ data: '{"latestId":21}' });
    latest().fail(2);
    vi.advanceTimersByTime(5000);
    expect(urls()).toEqual(['/stream', '/stream?after=970']);
  });

  it('leaves a lost connection to the browser, and a quiet one alone while its heart beats', () => {
    openLiveStream({ url: '/stream', onNews: () => undefined });
    latest().fail(0);
    for (let beat = 0; beat < 20; beat += 1) {
      vi.advanceTimersByTime(25_000);
      latest().ping();
    }
    expect(urls()).toHaveLength(1);
  });

  it('opens a new one when nothing was heard for more than a minute, as after the computer slept', () => {
    openLiveStream({ url: '/stream', onNews: () => undefined });
    const first = latest();
    vi.advanceTimersByTime(60_000);
    expect(urls()).toHaveLength(1);
    vi.advanceTimersByTime(30_000);
    expect(urls()).toHaveLength(2);
    expect(first.readyState).toBe(FakeEventSource.CLOSED);
  });

  it('does not wait any longer once somebody looks at the page or the network is back', () => {
    openLiveStream({ url: '/stream', onNews: () => undefined });
    latest().fail(2);
    page.visibilityState = 'hidden';
    page.dispatchEvent(new Event('visibilitychange'));
    expect(urls()).toHaveLength(1);
    page.visibilityState = 'visible';
    page.dispatchEvent(new Event('visibilitychange'));
    expect(urls()).toHaveLength(2);
    latest().fail(2);
    browser.dispatchEvent(new Event('online'));
    expect(urls()).toHaveLength(3);
    // The wait that was running is over: no second stream beside the new one.
    vi.advanceTimersByTime(20_000);
    expect(urls()).toHaveLength(3);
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
