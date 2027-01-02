/** A live stream without a server: what `openLiveStream` uses of `EventSource`. */
export class EventSourceStub {
  static readonly CLOSED = 2;
  static readonly open = new Set<EventSourceStub>();
  readonly readyState = 1;
  readonly url: string;
  onmessage: ((event: { readonly data: string }) => void) | null = null;

  constructor(url: string) {
    this.url = url;
    EventSourceStub.open.add(this);
  }

  /** The server tells every open page. */
  static send(news: object): void {
    if (EventSourceStub.open.size === 0) throw new Error('No page listens yet: wait for its stream first.');
    for (const stream of EventSourceStub.open) stream.onmessage?.({ data: JSON.stringify(news) });
  }

  /** Nobody is silent here: the heartbeat does not matter. */
  addEventListener(): void {
    return;
  }

  close(): void {
    EventSourceStub.open.delete(this);
  }
}
