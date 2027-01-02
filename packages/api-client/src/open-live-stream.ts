interface ILiveStreamOptions<TNews extends object> {
  /** An address that sends server-sent events, such as `/api/v1/notifications/stream`. */
  readonly url: string;
  readonly onNews: (news: TNews) => void;
}

const FIRST_WAIT_MS = 5000;
const LONGEST_WAIT_MS = 5 * 60_000;
/** The server sends a heartbeat every 25 seconds. After two lost ones nobody is at the other end any more. */
const SILENCE_MS = 70_000;
const CHECK_MS = 15_000;

/**
 * Listens until the returned function is called, and never misses news in between. A browser comes back by itself after
 * a lost connection, but gives up once the server refuses, as during an update of the shop, and does not notice a
 * connection that died while the computer slept; this opens a new one then, at the latest when somebody looks at the
 * page again.
 */
export const openLiveStream = <TNews extends object>({ url, onNews }: ILiveStreamOptions<TNews>): (() => void) => {
  let source: EventSource;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let after: number | undefined;
  let refusals = 0;
  let heardAt = 0;

  const open = (): void => {
    clearTimeout(timer);
    heardAt = Date.now();
    const current = new EventSource(after === undefined ? url : `${url}?after=${String(after)}`);
    current.onmessage = ({ data }: MessageEvent<string>) => {
      const news = JSON.parse(data) as TNews;
      refusals = 0;
      heardAt = Date.now();
      // Never back: what came once does not come again.
      if ('latestId' in news && typeof news.latestId === 'number') after = Math.max(after ?? 0, news.latestId);
      onNews(news);
    };
    current.addEventListener('ping', () => {
      heardAt = Date.now();
    });
    current.onerror = () => {
      if (current.readyState !== EventSource.CLOSED) return;
      timer = setTimeout(open, Math.min(FIRST_WAIT_MS * 2 ** refusals, LONGEST_WAIT_MS));
      refusals += 1;
    };
    source = current;
  };
  const reopenWhenSilent = (): void => {
    if (source.readyState === EventSource.CLOSED || Date.now() - heardAt < SILENCE_MS) return;
    source.close();
    open();
  };
  const wake = (): void => {
    if (document.visibilityState === 'hidden') return;
    if (source.readyState === EventSource.CLOSED) open();
    else reopenWhenSilent();
  };

  open();
  const check = setInterval(reopenWhenSilent, CHECK_MS);
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('online', wake);
  return () => {
    clearTimeout(timer);
    clearInterval(check);
    document.removeEventListener('visibilitychange', wake);
    window.removeEventListener('online', wake);
    source.close();
  };
};
